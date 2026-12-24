import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import multer from "multer";
import Brochure from "../models/Brochure.js";
import * as repository from "../repositories/brochureRepository.js";
import { serializeBrochure } from "../utils/brochureSerializer.js";
import {
  SECURE_BROCHURE_FOLDER,
  deleteAuthenticatedRawAsset,
  getAuthenticatedRawAsset,
  getBrochureFilename,
  renameAuthenticatedRawAsset,
  uploadSecureBrochure,
  uploadBrochurePreview,
  deleteBrochurePreview,
} from "../../../services/cloudinary/cloudinaryUploadService.js";
import logger from "../../../config/logger.js";

const TEMP_DIRECTORY = path.join(os.tmpdir(), "polyrib-brochures");
const MAX_BROCHURE_BYTES = 25 * 1024 * 1024;
fs.mkdirSync(TEMP_DIRECTORY, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, TEMP_DIRECTORY),
  filename: (req, file, cb) =>
    cb(
      null,
      `${crypto.randomUUID()}${path.extname(file.originalname || "").toLowerCase()}`,
    ),
});

export const brochureUploadMiddleware = multer({
  storage,
  limits: { fileSize: MAX_BROCHURE_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (
      ext !== ".pdf" ||
      !["application/pdf", "application/x-pdf"].includes(
        String(file.mimetype || "").toLowerCase(),
      )
    ) {
      const error = new Error("Only PDF brochures are allowed");
      error.statusCode = 415;
      return cb(error);
    }
    cb(null, true);
  },
}).single("brochure");

const removeTemporaryFile = async (file) => {
  if (file?.path) await fs.promises.unlink(file.path).catch(() => {});
};

const validatePdf = async (file) => {
  if (!file)
    throw Object.assign(new Error("A PDF brochure file is required"), {
      statusCode: 400,
    });
  if (file.size > MAX_BROCHURE_BYTES)
    throw Object.assign(new Error("Brochure exceeds the 25 MB size limit"), {
      statusCode: 413,
    });
  const handle = await fs.promises.open(file.path, "r");
  try {
    const signature = Buffer.alloc(5);
    await handle.read(signature, 0, 5, 0);
    if (signature.toString("ascii") !== "%PDF-")
      throw Object.assign(new Error("Invalid PDF file signature"), {
        statusCode: 415,
      });
  } finally {
    await handle.close();
  }
};

const hashFileSha256 = async (filePath) =>
  new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });

const slugify = (value) =>
  String(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const uploadPdf = async (file, canonicalName) => {
  await validatePdf(file);
  const [result, sha256] = await Promise.all([
    uploadSecureBrochure({
      filePath: file.path,
      productName: canonicalName,
    }),
    hashFileSha256(file.path),
  ]);
  if (result.resource_type !== "raw" || result.type !== "authenticated") {
    await deleteAuthenticatedRawAsset(result.public_id).catch(() => {});
    throw Object.assign(
      new Error("Cloudinary did not create an authenticated raw PDF"),
      { statusCode: 502 },
    );
  }
  if (!/^[a-f0-9]{64}$/.test(sha256)) {
    await deleteAuthenticatedRawAsset(result.public_id).catch(() => {});
    throw Object.assign(
      new Error("Failed to calculate a valid brochure SHA-256"),
      { statusCode: 500 },
    );
  }
  return {
    publicId: result.public_id,
    bytes: Number(result.bytes || file.size),
    originalFilename: file.originalname,
    sha256,
  };
};

export const listBrochures = async (query) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.max(1, Math.min(200, Number(query.limit) || 50));
  const search = String(query.search || "").trim();
  const mongoQuery = {};
  if (search)
    mongoQuery.$or = [
      { name: { $regex: search, $options: "i" } },
      { slug: { $regex: search, $options: "i" } },
      { originalFilename: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
    ];
  if (query.active !== undefined) mongoQuery.isActive = query.active === "true";
  if (query.format) mongoQuery.format = String(query.format).trim().toLowerCase();
  if (query.provider) mongoQuery.provider = String(query.provider).trim();
  if (query.deliveryType)
    mongoQuery.deliveryType = String(query.deliveryType).trim();
  if (query.createdFrom || query.createdTo) {
    mongoQuery.createdAt = {};
    if (query.createdFrom)
      mongoQuery.createdAt.$gte = new Date(`${query.createdFrom}T00:00:00.000Z`);
    if (query.createdTo)
      mongoQuery.createdAt.$lte = new Date(`${query.createdTo}T23:59:59.999Z`);
  }
  const sortField = ["name", "createdAt", "updatedAt", "bytes"].includes(
    query.sort,
  )
    ? query.sort
    : "updatedAt";
  const sortDir = query.order === "asc" ? 1 : -1;
  const [total, docs] = await Promise.all([
    repository.count(mongoQuery),
    repository.find(mongoQuery, {
      sort: { [sortField]: sortDir },
      skip: (page - 1) * limit,
      limit,
    }),
  ]);
  const items = await Promise.all(
    docs.map(async (doc) =>
      serializeBrochure(doc, await repository.countProducts(doc._id)),
    ),
  );
  return {
    items,
    meta: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

export const getBrochure = async (id) => {
  const doc = await repository.findById(id);
  if (!doc)
    throw Object.assign(new Error("Brochure not found"), { statusCode: 404 });
  const [count, products] = await Promise.all([
    repository.countProducts(doc._id),
    repository.findProducts(doc._id),
  ]);
  return { ...serializeBrochure(doc, count), products };
};

export const createBrochure = async (body, file) => {
  const name = String(body.name || "").trim();
  if (!name)
    throw Object.assign(new Error("Brochure name is required"), {
      statusCode: 400,
    });
  let slug = slugify(body.slug || name);
  if (!slug)
    throw Object.assign(new Error("Valid brochure slug is required"), {
      statusCode: 400,
    });
  if (await repository.findBySlug(slug))
    throw Object.assign(new Error("Duplicate brochure slug"), {
      statusCode: 409,
    });
  const filename = getBrochureFilename(name);
  const publicId = `${SECURE_BROCHURE_FOLDER}/${filename}`;
  if (await repository.findByPublicId(publicId)) {
    throw Object.assign(
      new Error(`Duplicate brochure public ID: ${filename}`),
      { statusCode: 409 },
    );
  }
  const existingAsset = await getAuthenticatedRawAsset(publicId);
  if (existingAsset.exists) {
    throw Object.assign(
      new Error(
        `A Cloudinary brochure asset already exists at ${filename}. Replace the existing brochure instead.`,
      ),
      { statusCode: 409 },
    );
  }

  let uploaded;
  let preview = null;
  try {
    uploaded = await uploadPdf(file, name);
    preview = await uploadBrochurePreview({
      filePath: file.path,
      brochureName: name,
      brochureSlug: slug,
    }).catch((previewError) => {
      logger.warn(
        { err: previewError, brochureName: name },
        "Brochure preview generation failed; the card will use the fallback",
      );
      return null;
    });
  } finally {
    await removeTemporaryFile(file);
  }
  try {
    const doc = await repository.create({
      name,
      slug,
      description: String(body.description || "").trim(),
      provider: "cloudinary",
      publicId: uploaded.publicId,
      resourceType: "raw",
      deliveryType: "authenticated",
      originalFilename: uploaded.originalFilename,
      format: "pdf",
      bytes: uploaded.bytes,
      uploadedAt: new Date(),
      sha256: uploaded.sha256,
      previewPublicId: preview?.publicId || "",
      previewUrl: preview?.previewUrl || "",
      isActive:
        body.isActive === undefined
          ? true
          : body.isActive === true || body.isActive === "true",
    });
    return serializeBrochure(doc);
  } catch (error) {
    await deleteAuthenticatedRawAsset(uploaded.publicId).catch(() => {});
    if (preview?.publicId) {
      await deleteBrochurePreview(preview.publicId).catch(() => {});
    }
    throw error;
  }
};

export const updateBrochure = async (id, body) => {
  const doc = await repository.findById(id);
  if (!doc)
    throw Object.assign(new Error("Brochure not found"), { statusCode: 404 });
  const patch = {};
  let publicIdRename = null;
  if (body.name !== undefined) {
    patch.name = String(body.name).trim();
    if (!patch.name)
      throw Object.assign(new Error("Brochure name is required"), {
        statusCode: 400,
      });
  }
  if (body.description !== undefined)
    patch.description = String(body.description).trim();
  if (body.slug !== undefined) {
    patch.slug = slugify(body.slug);
    if (!patch.slug)
      throw Object.assign(new Error("Valid brochure slug is required"), {
        statusCode: 400,
      });
  }
  if (body.isActive !== undefined)
    patch.isActive = body.isActive === true || body.isActive === "true";
  if (patch.isActive === undefined && body.isActive !== undefined) {
    throw Object.assign(new Error("isActive must be a boolean"), {
      statusCode: 400,
    });
  }
  if (Object.keys(patch).length === 0)
    throw Object.assign(new Error("No brochure fields supplied"), {
      statusCode: 400,
    });
  if (patch.slug) {
    const duplicate = await repository.findBySlug(patch.slug);
    if (duplicate && String(duplicate._id) !== String(doc._id)) {
      throw Object.assign(new Error("Duplicate brochure slug"), {
        statusCode: 409,
      });
    }
  }
  if (patch.name && patch.name !== doc.name) {
    const canonicalFilename = getBrochureFilename(patch.name);
    const canonicalPublicId = `${SECURE_BROCHURE_FOLDER}/${canonicalFilename}`;
    const duplicate = await repository.findByPublicId(canonicalPublicId);
    if (duplicate && String(duplicate._id) !== String(doc._id)) {
      throw Object.assign(
        new Error(`Duplicate brochure public ID: ${canonicalFilename}`),
        { statusCode: 409 },
      );
    }
    const canonicalAsset = await getAuthenticatedRawAsset(canonicalPublicId);
    if (canonicalAsset.exists) {
      throw Object.assign(
        new Error(
          `A Cloudinary brochure asset already exists at ${canonicalFilename}. Replace or rename the existing brochure safely first.`,
        ),
        { statusCode: 409 },
      );
    }
    await renameAuthenticatedRawAsset(doc.publicId, canonicalPublicId);
    publicIdRename = {
      fromPublicId: doc.publicId,
      toPublicId: canonicalPublicId,
    };
    patch.publicId = canonicalPublicId;
  }
  try {
    const updated = await repository.updateById(id, patch);
    return serializeBrochure(
      updated,
      await repository.countProducts(updated._id),
    );
  } catch (error) {
    if (publicIdRename) {
      await renameAuthenticatedRawAsset(
        publicIdRename.toPublicId,
        publicIdRename.fromPublicId,
      ).catch((rollbackError) => {
        logger.error(
          { err: rollbackError, brochureId: String(doc._id) },
          "Brochure name/public ID rename rollback failed",
        );
      });
    }
    throw error;
  }
};

export const replaceBrochure = async (id, file, replacedBy = "") => {
  const doc = await repository.findById(id);
  if (!doc)
    throw Object.assign(new Error("Brochure not found"), { statusCode: 404 });
  const canonicalFilename = getBrochureFilename(doc.name);
  const canonicalPublicId = `${SECURE_BROCHURE_FOLDER}/${canonicalFilename}`;
  const duplicate = await repository.findByPublicId(canonicalPublicId);
  if (duplicate && String(duplicate._id) !== String(doc._id)) {
    throw Object.assign(
      new Error(`Duplicate brochure public ID: ${canonicalFilename}`),
      { statusCode: 409 },
    );
  }

  const canonicalAsset = await getAuthenticatedRawAsset(canonicalPublicId);
  if (canonicalAsset.exists && doc.publicId !== canonicalPublicId) {
    throw Object.assign(
      new Error(
        `A Cloudinary brochure asset already exists at ${canonicalFilename}. Use the existing brochure record or rename it first.`,
      ),
      { statusCode: 409 },
    );
  }

  let backupPublicId = null;
  const oldPublicId = doc.publicId;
  let uploaded;
  let preview = null;
  try {
    if (oldPublicId && oldPublicId !== canonicalPublicId) {
      const oldAsset = await getAuthenticatedRawAsset(oldPublicId);
      if (oldAsset.exists) {
        backupPublicId = `${SECURE_BROCHURE_FOLDER}/${crypto.randomUUID()}-replacement-backup.pdf`;
        await renameAuthenticatedRawAsset(oldPublicId, backupPublicId);
      }
    } else if (canonicalAsset.exists) {
      backupPublicId = `${SECURE_BROCHURE_FOLDER}/${crypto.randomUUID()}-replacement-backup.pdf`;
      await renameAuthenticatedRawAsset(canonicalPublicId, backupPublicId);
    }

    try {
      uploaded = await uploadPdf(file, doc.name);
      preview = await uploadBrochurePreview({
        filePath: file.path,
        brochureName: doc.name,
        brochureSlug: doc.slug,
      }).catch((previewError) => {
        logger.warn(
          { err: previewError, brochureId: String(doc._id) },
          "Replaced brochure preview generation failed; the card will use the fallback",
        );
        return null;
      });
    } catch (error) {
      if (backupPublicId) {
        await renameAuthenticatedRawAsset(backupPublicId, oldPublicId).catch(
          (rollbackError) => {
            logger.error(
              { err: rollbackError, brochureId: String(doc._id) },
              "Brochure replacement rollback failed while restoring the original Cloudinary asset",
            );
          },
        );
      }
      throw error;
    }
  } catch (error) {
    await removeTemporaryFile(file);
    throw error;
  } finally {
    if (!uploaded) await removeTemporaryFile(file);
  }

  await removeTemporaryFile(file);
  try {
    const previewPatch = preview
      ? {
          previewPublicId: preview.publicId,
          previewUrl: preview.previewUrl,
        }
      : {};
    const updated = await repository.updateById(id, {
      $set: {
        publicId: uploaded.publicId,
        resourceType: "raw",
        deliveryType: "authenticated",
        originalFilename: uploaded.originalFilename,
        format: "pdf",
        bytes: uploaded.bytes,
        sha256: uploaded.sha256,
        uploadedAt: new Date(),
        ...previewPatch,
      },
      $push: {
        replacementHistory: {
          publicId: oldPublicId,
          originalFilename: doc.originalFilename || "",
          bytes: doc.bytes || 0,
          sha256: doc.sha256 || "",
          replacedAt: new Date(),
          replacedBy: String(replacedBy || ""),
        },
      },
    });
    if (backupPublicId) {
      await deleteAuthenticatedRawAsset(backupPublicId).catch((error) => {
        logger.warn(
          { err: error, brochureId: String(doc._id) },
          "Replaced brochure backup asset could not be deleted; original asset remains available for manual cleanup",
        );
      });
    }
    if (
      preview?.publicId &&
      doc.previewPublicId &&
      doc.previewPublicId !== preview.publicId
    ) {
      await deleteBrochurePreview(doc.previewPublicId).catch((error) => {
        logger.warn(
          { err: error, brochureId: String(doc._id) },
          "Old brochure preview could not be deleted",
        );
      });
    }
    return serializeBrochure(
      updated,
      await repository.countProducts(updated._id),
    );
  } catch (error) {
    if (uploaded?.publicId) {
      await deleteAuthenticatedRawAsset(uploaded.publicId).catch(() => {});
    }
    if (backupPublicId) {
      await renameAuthenticatedRawAsset(backupPublicId, oldPublicId).catch(
        (rollbackError) => {
          logger.error(
            { err: rollbackError, brochureId: String(doc._id) },
            "Brochure replacement rollback failed after database update failure",
          );
        },
      );
    }
    throw error;
  }
};

export const setBrochureStatus = async (id, isActive) => {
  if (typeof isActive !== "boolean")
    throw Object.assign(new Error("isActive boolean is required"), {
      statusCode: 400,
    });
  const updated = await repository.updateById(id, { isActive });
  if (!updated)
    throw Object.assign(new Error("Brochure not found"), { statusCode: 404 });
  return serializeBrochure(
    updated,
    await repository.countProducts(updated._id),
  );
};

export const deleteBrochure = async (id) => {
  const doc = await repository.findById(id);
  if (!doc)
    throw Object.assign(new Error("Brochure not found"), { statusCode: 404 });
  const count = await repository.countProducts(doc._id);
  if (count > 0)
    throw Object.assign(
      new Error(
        `Brochure is still referenced by ${count} product(s). Deactivate it instead.`,
      ),
      { statusCode: 409 },
    );
  await repository.deleteById(id);
  if (doc.previewPublicId) {
    await deleteBrochurePreview(doc.previewPublicId).catch(() => {});
  }
  await deleteAuthenticatedRawAsset(doc.publicId).catch((error) => {
    error.statusCode = 502;
    throw error;
  });
  return { id: String(doc._id), deleted: true };
};

export const getAssociatedProducts = async (id) => {
  const doc = await repository.findById(id);
  if (!doc)
    throw Object.assign(new Error("Brochure not found"), { statusCode: 404 });
  return repository.findProducts(doc._id);
};
