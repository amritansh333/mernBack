import cloudinary from "../../config/cloudinary.js";
export const SECURE_BROCHURE_FOLDER = "polyrib/secure-brochures";

const validResourceTypes = new Set(["image", "video", "raw"]);
const validDeliveryTypes = new Set(["upload", "authenticated"]);

const normalizeResourceType = (resourceType) => {
  if (!resourceType || !validResourceTypes.has(resourceType)) {
    throw new Error(
      `Unsupported Cloudinary resource type: ${resourceType}. Expected one of: image, video, raw.`,
    );
  }

  return resourceType;
};

const normalizeDeliveryType = (deliveryType) => {
  if (!deliveryType || !validDeliveryTypes.has(deliveryType)) {
    throw new Error(
      `Unsupported Cloudinary delivery type: ${deliveryType}. Expected one of: upload, authenticated.`,
    );
  }

  return deliveryType;
};

export const uploadAsset = async ({
  filePath,
  folder,
  publicId,
  resourceType = "image",
  type = "upload",
  deliveryType = type,
  overwrite = true,
  invalidate = false,
}) => {
  if (!filePath || typeof filePath !== "string") {
    throw new Error("filePath is required for Cloudinary upload");
  }

  if (!folder || typeof folder !== "string") {
    throw new Error("folder is required for Cloudinary upload");
  }

  if (!publicId || typeof publicId !== "string") {
    throw new Error("publicId is required for Cloudinary upload");
  }

  const normalizedResourceType = normalizeResourceType(resourceType);
  const normalizedDeliveryType = normalizeDeliveryType(deliveryType ?? type);

  return cloudinary.uploader.upload(filePath, {
    folder,
    public_id: publicId,
    resource_type: normalizedResourceType,
    type: normalizedDeliveryType,
    overwrite,
    invalidate,
  });
};

export const getBrochureFilename = (productName) => {
  if (typeof productName !== "string" || !productName.trim()) {
    throw new Error(
      "A product name is required to generate a brochure filename",
    );
  }

  const withoutExtension = productName.trim().replace(/\.pdf$/i, "");
  const normalized = withoutExtension
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!normalized) {
    throw new Error("Product name does not contain a valid filename component");
  }

  return `${normalized}.pdf`;
};

export const uploadSecureBrochure = async ({ filePath, productName }) => {
  if (!filePath || typeof filePath !== "string") {
    throw new Error("filePath is required for secure brochure upload");
  }

  const brochureFilename = getBrochureFilename(productName);
  const expectedPublicId = `${SECURE_BROCHURE_FOLDER}/${brochureFilename}`;

  const existing = await getAuthenticatedRawAsset(expectedPublicId);
  if (existing.exists) {
    const error = new Error(
      `A brochure asset already exists at ${brochureFilename}. Choose a unique brochure name or replace the existing brochure.`,
    );
    error.statusCode = 409;
    throw error;
  }

  const result = await cloudinary.uploader.upload(filePath, {
    folder: SECURE_BROCHURE_FOLDER,
    public_id: brochureFilename,
    resource_type: "raw",
    type: "authenticated",
    overwrite: false,
    invalidate: true,
    unique_filename: false,
    use_filename: false,
  });

  const returnedPublicId =
    typeof result?.public_id === "string" ? result.public_id.trim() : "";
  if (
    !returnedPublicId ||
    returnedPublicId !== expectedPublicId ||
    returnedPublicId.includes("..")
  ) {
    if (
      returnedPublicId &&
      returnedPublicId.startsWith(`${SECURE_BROCHURE_FOLDER}/`) &&
      !returnedPublicId.includes("..")
    ) {
      await deleteAuthenticatedRawAsset(returnedPublicId).catch(() => {});
    }
    throw new Error(
      "Cloudinary returned an invalid public ID for the secure brochure",
    );
  }

  if (result.resource_type !== "raw" || result.type !== "authenticated") {
    await deleteAuthenticatedRawAsset(returnedPublicId);
    throw new Error(
      "Cloudinary did not create the brochure as an authenticated raw asset",
    );
  }

  return result;
};

export const getAuthenticatedRawAsset = async (publicId) => {
  if (
    !publicId ||
    typeof publicId !== "string" ||
    !publicId.startsWith(`${SECURE_BROCHURE_FOLDER}/`) ||
    publicId.includes("..")
  ) {
    throw new Error("Invalid secure brochure public ID");
  }

  try {
    const resource = await cloudinary.api.resource(publicId, {
      resource_type: "raw",
      type: "authenticated",
    });
    return {
      exists: true,
      resource,
      authenticated:
        resource.resource_type === "raw" &&
        (!resource.type || resource.type === "authenticated"),
    };
  } catch (error) {
    if (error?.http_code === 404 || error?.error?.http_code === 404) {
      return { exists: false, resource: null, authenticated: false };
    }
    throw error;
  }
};

export const renameAuthenticatedRawAsset = async (fromPublicId, toPublicId) => {
  for (const publicId of [fromPublicId, toPublicId]) {
    if (
      !publicId ||
      typeof publicId !== "string" ||
      !publicId.startsWith(`${SECURE_BROCHURE_FOLDER}/`) ||
      publicId.includes("..")
    ) {
      throw new Error("Invalid secure brochure public ID");
    }
  }
  if (fromPublicId === toPublicId) {
    throw new Error(
      "Cloudinary source and destination public IDs must be different",
    );
  }

  return cloudinary.uploader.rename(fromPublicId, toPublicId, {
    resource_type: "raw",
    type: "authenticated",
    to_type: "authenticated",
    overwrite: false,
    invalidate: true,
  });
};

export const deleteAuthenticatedRawAsset = async (publicId) => {
  if (
    !publicId ||
    typeof publicId !== "string" ||
    !publicId.startsWith(`${SECURE_BROCHURE_FOLDER}/`) ||
    publicId.includes("..")
  ) {
    throw new Error("Invalid secure brochure public ID");
  }

  return cloudinary.uploader.destroy(publicId, {
    resource_type: "raw",
    type: "authenticated",
    invalidate: true,
  });
};

export const uploadBrochurePreview = async ({
  filePath,
  brochureName,
  brochureSlug,
}) => {
  if (!filePath || typeof filePath !== "string") {
    throw new Error("filePath is required for brochure preview upload");
  }
  if (!brochureName || typeof brochureName !== "string") {
    throw new Error("brochureName is required for brochure preview upload");
  }

  const normalized = brochureName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (!normalized) {
    throw new Error("Brochure name does not contain a valid preview name");
  }
  const slug = String(brochureSlug || normalized)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!slug) {
    throw new Error("Brochure slug does not contain a valid preview name");
  }
  const publicId = `polyrib/brochure-previews/${slug}`;
  const result = await cloudinary.uploader.upload(filePath, {
    folder: "polyrib/brochure-previews",
    public_id: slug,
    resource_type: "image",
    type: "upload",
    format: "jpg",
    page: "1",
    pages: "1",
    overwrite: true,
    invalidate: true,
    unique_filename: false,
    use_filename: false,
  });

  const returnedPublicId =
    typeof result?.public_id === "string" ? result.public_id.trim() : "";
  if (!returnedPublicId || result.resource_type !== "image") {
    throw new Error("Cloudinary did not create a brochure preview image");
  }

  const previewUrl = cloudinary.url(returnedPublicId, {
    resource_type: "image",
    type: "upload",
    secure: true,
    format: "jpg",
    transformation: [
      { width: 1200, crop: "limit" },
      { quality: "auto", fetch_format: "auto" },
    ],
  });

  return { publicId: returnedPublicId, previewUrl };
};

export const deleteBrochurePreview = async (publicId) => {
  if (
    !publicId ||
    typeof publicId !== "string" ||
    !publicId.startsWith("polyrib/brochure-previews/")
  ) {
    return;
  }
  return cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    type: "upload",
    invalidate: true,
  });
};

export default {
  uploadAsset,
  getBrochureFilename,
  uploadSecureBrochure,
  getAuthenticatedRawAsset,
  renameAuthenticatedRawAsset,
  deleteAuthenticatedRawAsset,
};
