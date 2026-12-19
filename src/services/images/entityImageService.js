import crypto from "crypto";
import Product from "../../models/Product.js";
import Category from "../../models/Category.js";
import SubCategory from "../../models/SubCategory.js";
import Brand from "../../models/Brand.js";
import BlogPost from "../../models/BlogPost.js";
import Industry from "../../models/Industry.js";
import { validateImageBuffer } from "./validationService.js";
import {
  deleteStoredImageUrl,
  moveEntityDirectory,
  deleteEntityDirectory,
  writeImageFile,
} from "./storageService.js";

export const ENTITY_MODELS = {
  products: { model: Product, directory: "products" },
  categories: { model: Category, directory: "categories" },
  subcategories: { model: SubCategory, directory: "subcategories" },
  brands: { model: Brand, directory: "brands" },
  blogs: { model: BlogPost, directory: "blogs" },
  industries: { model: Industry, directory: "industries" },
};

export const findEntity = async (entityType, id) => {
  const entry = ENTITY_MODELS[entityType];
  if (!entry)
    throw Object.assign(new Error("Invalid entity type"), { statusCode: 404 });
  const query = entry.model.findById(id);
  const entity = entityType === "brands" ? await query.lean() : await query;
  if (!entity)
    throw Object.assign(new Error("Entity not found"), { statusCode: 404 });
  return entity;
};

const getImageId = (image, index = 0) =>
  String(
    image?.id ||
      image?.pubId ||
      image?._id ||
      `legacy-${index}-${crypto
        .createHash("sha1")
        .update(String(image?.url || image?.imageUrl || ""))
        .digest("hex")
        .slice(0, 12)}`,
  );

const getLegacyImageUrl = (entity) =>
  entity?.imageUrl || entity?.image || entity?.primaryImage || null;

const normalizeBrandPrimaryImage = (images, primaryImageId) => {
  const existingPrimary = images.some(
    (image, index) => getImageId(image, index) === String(primaryImageId),
  );
  const normalizedPrimaryId = existingPrimary
    ? String(primaryImageId)
    : images.length
      ? getImageId(images[0], 0)
      : null;

  return {
    images: images.map((image, index) => ({
      ...(typeof image?.toObject === "function" ? image.toObject() : image),
      id: getImageId(image, index),
      isPrimary: getImageId(image, index) === normalizedPrimaryId,
    })),
    primaryImageId: normalizedPrimaryId,
  };
};

const persistEntityGallery = async (
  entityType,
  entity,
  images,
  primaryImageId,
  { clearLegacyImages = false } = {},
) => {
  if (entityType !== "brands") {
    entity.images = images;
    entity.primaryImageId = primaryImageId;
    if (clearLegacyImages) {
      entity.image = undefined;
      entity.imageUrl = undefined;
      entity.primaryImage = undefined;
    }
    await entity.save();
    return entity;
  }

  const gallery = normalizeBrandPrimaryImage(images, primaryImageId);
  const update = {
    $set: {
      images: gallery.images,
      primaryImageId: gallery.primaryImageId,
    },
  };
  if (clearLegacyImages) {
    update.$unset = { image: "", imageUrl: "", primaryImage: "" };
  }
  const entry = ENTITY_MODELS[entityType];
  const result = await entry.model.collection.updateOne(
    { _id: entity._id },
    update,
  );
  if (!result.matchedCount) {
    throw Object.assign(new Error("Entity not found"), { statusCode: 404 });
  }

  const updated = {
    ...entity,
    images: gallery.images,
    primaryImageId: gallery.primaryImageId,
  };
  if (clearLegacyImages) {
    delete updated.image;
    delete updated.imageUrl;
    delete updated.primaryImage;
  }
  return updated;
};

export const normalizeGallery = (entity) => {
  let images = Array.isArray(entity?.images)
    ? [...entity.images].map((image) =>
        typeof image?.toObject === "function" ? image.toObject() : image,
      )
    : [];

  if (!images.length) {
    const legacyUrl = getLegacyImageUrl(entity);
    if (legacyUrl) {
      images = [
        {
          id: `legacy-0-${crypto.createHash("sha1").update(String(legacyUrl)).digest("hex").slice(0, 12)}`,
          filename: String(legacyUrl).split("/").pop() || "legacy-image",
          url: legacyUrl,
          alt: "",
          format: String(legacyUrl).toLowerCase().endsWith(".png")
            ? "png"
            : String(legacyUrl).toLowerCase().endsWith(".webp")
              ? "webp"
              : "jpg",
          size: 0,
          width: 0,
          height: 0,
          order: 0,
        },
      ];
    }
  }

  images = images
    .map((image, index) => ({ ...image, id: getImageId(image, index) }))
    .sort(
      (a, b) =>
        (Number.isFinite(Number(a.order)) ? Number(a.order) : 0) -
        (Number.isFinite(Number(b.order)) ? Number(b.order) : 0),
    )
    .map((image, index) => ({ ...image, order: index, sortOrder: index }));

  let primaryImageId = entity?.primaryImageId || null;
  if (
    primaryImageId &&
    !images.some((image) => image.id === String(primaryImageId))
  )
    primaryImageId = null;
  if (!primaryImageId && images.length) primaryImageId = images[0].id;
  images = images.map((image) => ({
    ...image,
    isPrimary: String(image.id) === String(primaryImageId),
  }));
  return { images, primaryImageId };
};

export const getEntityImages = async (entityType, id) => {
  const entity = await findEntity(entityType, id);
  return normalizeGallery(entity);
};

export const uploadEntityImages = async (entityType, id, files) => {
  if (!Array.isArray(files) || files.length === 0)
    throw Object.assign(new Error("At least one image is required"), {
      statusCode: 400,
    });
  const entity = await findEntity(entityType, id);
  const written = [];
  try {
    for (const file of files) {
      const metadata = await validateImageBuffer(file);
      const stored = await writeImageFile({
        entityType,
        slug: entity.slug,
        originalName: file.originalname,
        format: metadata.format,
        buffer: file.buffer,
      });
      written.push({
        id: crypto.randomUUID(),
        filename: stored.filename,
        url: stored.url,
        alt: "",
        ...metadata,
        order: (entity.images?.length || 0) + written.length,
        createdAt: new Date(),
      });
    }
    let existing = Array.isArray(entity.images) ? [...entity.images] : [];
    if (!existing.length) {
      const legacyGallery = normalizeGallery(entity);
      if (legacyGallery.images.length) existing = legacyGallery.images;
      if (!entity.primaryImageId)
        entity.primaryImageId = legacyGallery.primaryImageId;
    }
    const combined = [...existing, ...written].map((image, order) => ({
      ...image,
      order,
      sortOrder: order,
      isPrimary: false,
    }));
    let primaryImageId = entity.primaryImageId;
    if (entityType === "brands") {
      if (
        !combined.some((image) => String(image.id) === String(primaryImageId))
      ) {
        primaryImageId = combined[0]?.id || null;
      }
    } else if (!primaryImageId && combined.length) {
      primaryImageId = combined[0].id;
    }
    const updatedImages = combined.map((image) => ({
      ...image,
      isPrimary: String(image.id) === String(primaryImageId),
    }));
    const updated = await persistEntityGallery(
      entityType,
      entity,
      updatedImages,
      primaryImageId,
    );
    return normalizeGallery(updated);
  } catch (error) {
    if (entityType === "brands") {
      const cleanupErrors = [];
      for (const image of written) {
        try {
          await deleteStoredImageUrl(image.url);
        } catch (cleanupError) {
          cleanupErrors.push(cleanupError);
        }
      }
      if (cleanupErrors.length) {
        throw Object.assign(
          new Error(
            "Brand image upload failed and one or more uploaded files could not be removed",
          ),
          { statusCode: 500, cause: error, cleanupErrors },
        );
      }
    } else {
      for (const image of written)
        await deleteStoredImageUrl(image.url).catch(() => {});
    }
    throw error;
  }
};

export const deleteEntityImage = async (entityType, id, targetId) => {
  const entity = await findEntity(entityType, id);
  let images = Array.isArray(entity.images)
    ? [...entity.images].map((image) =>
        typeof image?.toObject === "function" ? image.toObject() : image,
      )
    : [];
  if (!images.length) {
    const legacy = normalizeGallery(entity);
    images = legacy.images.map((image, index) => ({
      ...image,
      id: getImageId(image, index),
      order: index,
    }));
  }
  const targetIndex = images.findIndex(
    (image, index) => getImageId(image, index) === targetId,
  );
  const target = targetIndex >= 0 ? images[targetIndex] : null;
  if (!target)
    throw Object.assign(new Error("Image not found"), { statusCode: 404 });

  const remaining = images
    .filter((_, index) => index !== targetIndex)
    .map((image, order) => ({
      ...image,
      id: getImageId(image, order),
      order,
      sortOrder: order,
    }));
  const oldPrimary = entity.primaryImageId;
  const originalImages = [...images];
  const targetStoredId = getImageId(target, targetIndex);
  if (String(oldPrimary) === String(targetStoredId) || !oldPrimary) {
    entity.primaryImageId = remaining[0]?.id || null;
  }
  remaining.forEach((image) => {
    image.isPrimary = String(image.id) === String(entity.primaryImageId);
  });
  const updated = await persistEntityGallery(
    entityType,
    entity,
    remaining,
    entity.primaryImageId,
    { clearLegacyImages: !remaining.length },
  );
  try {
    await deleteStoredImageUrl(target.url);
  } catch (error) {
    if (entityType === "brands") {
      const restore = {
        $set: { images: originalImages, primaryImageId: oldPrimary },
      };
      const unset = {};
      for (const key of ["image", "imageUrl", "primaryImage"]) {
        if (entity[key] === undefined) unset[key] = "";
        else restore.$set[key] = entity[key];
      }
      if (Object.keys(unset).length) restore.$unset = unset;
      await ENTITY_MODELS[entityType].model.collection.updateOne(
        { _id: entity._id },
        restore,
      );
    } else {
      entity.images = images;
      entity.primaryImageId = oldPrimary;
      await entity.save().catch(() => {});
    }
    throw Object.assign(
      new Error(
        "Cloud or local image deletion failed; database reference was restored",
      ),
      { statusCode: 502 },
    );
  }
  return normalizeGallery(updated);
};

export const setPrimaryImage = async (entityType, id, targetId) => {
  const entity = await findEntity(entityType, id);
  let images = Array.isArray(entity.images) ? entity.images : [];
  if (!images.length) {
    const legacy = normalizeGallery(entity);
    images = legacy.images.map((image, index) => ({
      ...image,
      id: getImageId(image, index),
      order: index,
    }));
  }
  if (!images.some((image, index) => getImageId(image, index) === targetId))
    throw Object.assign(new Error("Image not found"), { statusCode: 404 });
  const updatedImages = images.map((image, index) => ({
    ...(typeof image.toObject === "function" ? image.toObject() : image),
    id: getImageId(image, index),
    order: index,
    sortOrder: index,
    isPrimary: getImageId(image, index) === targetId,
  }));
  const updated = await persistEntityGallery(
    entityType,
    entity,
    updatedImages,
    targetId,
  );
  return normalizeGallery(updated);
};

export const updateEntityImageAlt = async (entityType, id, targetId, alt) => {
  if (typeof alt !== "string")
    throw Object.assign(new Error("alt must be a string"), { statusCode: 400 });
  if (alt.length > 500)
    throw Object.assign(new Error("Alt text must be 500 characters or fewer"), {
      statusCode: 400,
    });
  const entity = await findEntity(entityType, id);
  let images = Array.isArray(entity.images) ? [...entity.images] : [];
  if (!images.length) {
    const legacy = normalizeGallery(entity);
    images = legacy.images.map((image, index) => ({
      ...image,
      id: getImageId(image, index),
      order: index,
    }));
  }
  const index = images.findIndex(
    (image, imageIndex) => getImageId(image, imageIndex) === targetId,
  );
  if (index < 0)
    throw Object.assign(new Error("Image not found"), { statusCode: 404 });
  const updatedImage =
    typeof images[index].toObject === "function"
      ? images[index].toObject()
      : { ...images[index] };
  updatedImage.id = updatedImage.id || getImageId(updatedImage, index);
  updatedImage.alt = alt;
  images[index] = updatedImage;
  const saved = await persistEntityGallery(
    entityType,
    entity,
    images,
    entity.primaryImageId,
  );
  return normalizeGallery(saved);
};

export const reorderEntityImages = async (entityType, id, imageIds) => {
  if (
    !Array.isArray(imageIds) ||
    !imageIds.every((value) => typeof value === "string")
  )
    throw Object.assign(new Error("imageIds must be an array"), {
      statusCode: 400,
    });
  if (new Set(imageIds).size !== imageIds.length)
    throw Object.assign(new Error("Duplicate image IDs are not allowed"), {
      statusCode: 400,
    });
  const entity = await findEntity(entityType, id);
  let images = Array.isArray(entity.images)
    ? [...entity.images].map((image) =>
        typeof image?.toObject === "function" ? image.toObject() : image,
      )
    : [];
  if (!images.length) {
    const legacy = normalizeGallery(entity);
    images = legacy.images.map((image, index) => ({
      ...image,
      id: getImageId(image, index),
      order: index,
    }));
  }
  if (imageIds.length !== images.length)
    throw Object.assign(new Error("Every image ID must be submitted"), {
      statusCode: 400,
    });
  const byId = new Map(
    images.map((image, index) => [getImageId(image, index), image]),
  );
  if (imageIds.some((imageId) => !byId.has(imageId)))
    throw Object.assign(
      new Error("One or more image IDs do not belong to this entity"),
      { statusCode: 400 },
    );
  const updatedImages = imageIds.map((targetId, order) => ({
    ...byId.get(targetId),
    id: getImageId(byId.get(targetId), order),
    order,
    sortOrder: order,
    isPrimary:
      String(getImageId(byId.get(targetId), order)) ===
      String(entity.primaryImageId),
  }));
  const updated = await persistEntityGallery(
    entityType,
    entity,
    updatedImages,
    entity.primaryImageId,
  );
  return normalizeGallery(updated);
};

export const moveEntityImages = async (entityType, oldSlug, newSlug) => {
  await moveEntityDirectory(entityType, oldSlug, newSlug);
  const entry = ENTITY_MODELS[entityType];
  if (!entry) return;
  const query = entry.model.findOne({ slug: oldSlug });
  const entity = entityType === "brands" ? await query.lean() : await query;
  if (!entity) return;
  const oldPrefix = `/uploads/${entityType}/${encodeURIComponent(oldSlug)}/`;
  const newPrefix = `/uploads/${entityType}/${encodeURIComponent(newSlug)}/`;
  const images = (entity.images || []).map((image) =>
    image.url?.startsWith(oldPrefix)
      ? { ...image, url: image.url.replace(oldPrefix, newPrefix) }
      : image,
  );
  if (entityType === "brands") {
    await entry.model.collection.updateOne(
      { _id: entity._id },
      { $set: { images } },
    );
  } else {
    entity.images = images;
    await entity.save();
  }
};

export const deleteEntityImages = (entityType, slug) =>
  deleteEntityDirectory(entityType, slug);
