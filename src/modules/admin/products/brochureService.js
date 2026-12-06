import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import multer from "multer";
import Product from "../../../models/Product.js";
import {
  deleteAuthenticatedRawAsset,
  uploadSecureBrochure,
  SECURE_BROCHURE_FOLDER,
} from "../../../services/cloudinary/cloudinaryUploadService.js";
import logger from "../../../config/logger.js";

const MAX_BROCHURE_BYTES = 25 * 1024 * 1024;
const TEMP_DIRECTORY = path.join(os.tmpdir(), "polyrib-secure-brochures");
const activeOperations = new Set();

fs.mkdirSync(TEMP_DIRECTORY, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, TEMP_DIRECTORY),
  filename: (req, file, cb) => {
    cb(null, `${crypto.randomUUID()}${path.extname(file.originalname || "").toLowerCase()}`);
  },
});

const brochureUpload = multer({
  storage,
  limits: { fileSize: MAX_BROCHURE_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const extension = path.extname(file.originalname || "").toLowerCase();
    if (
      extension !== ".pdf" ||
      !["application/pdf", "application/x-pdf"].includes(
        String(file.mimetype || "").toLowerCase(),
      )
    ) {
      const error = new Error("Only PDF brochures are allowed");
      error.statusCode = 415;
      return cb(error);
    }
    return cb(null, true);
  },
}).single("brochure");

export const brochureUploadMiddleware = (req, res, next) =>
  brochureUpload(req, res, async (error) => {
    if (error && req.file?.path) {
      await removeTemporaryFile(req.file);
    }
    next(error);
  });

export const hasActiveBrochureOperation = (productId) =>
  activeOperations.has(String(productId));

export const acquireBrochureOperation = (productId) => {
  const key = String(productId);
  if (activeOperations.has(key)) return false;
  activeOperations.add(key);
  return true;
};

export const releaseBrochureOperation = (productId) =>
  activeOperations.delete(String(productId));

const removeTemporaryFile = async (file) => {
  if (!file?.path) return;
  try {
    await fs.promises.unlink(file.path);
  } catch (error) {
    if (error?.code !== "ENOENT") {
      logger.warn(
        { error: error?.message, tempFile: file.path },
        "Unable to remove temporary brochure upload",
      );
    }
  }
};

const validatePdfSignature = async (file) => {
  const handle = await fs.promises.open(file.path, "r");
  try {
    const signature = Buffer.alloc(5);
    await handle.read(signature, 0, 5, 0);
    return signature.toString("ascii") === "%PDF-";
  } finally {
    await handle.close();
  }
};

const safeBrochureMetadata = (product) => {
  const brochure = product?.brochure;
  if (!brochure?.publicId) return null;

  return {
    provider: brochure.provider,
    publicId: brochure.publicId,
    resourceType: brochure.resourceType,
    deliveryType: brochure.deliveryType,
    originalFilename: brochure.originalFilename || "",
    format: brochure.format || "pdf",
    bytes: brochure.bytes || 0,
    uploadedAt: brochure.uploadedAt || null,
  };
};

export const getBrochureDetails = async (productId) => {
  const product = await Product.findById(productId)
    .select("_id name slug brochure")
    .lean();
  if (!product) {
    const error = new Error("Product not found");
    error.statusCode = 404;
    throw error;
  }
  return {
    product: {
      id: String(product._id),
      name: product.name,
      slug: product.slug,
    },
    brochure: safeBrochureMetadata(product),
  };
};

export const uploadBrochure = async (productId, file) => {
  if (!acquireBrochureOperation(productId)) {
    const error = new Error("A brochure operation is already in progress");
    error.statusCode = 409;
    throw error;
  }

  let uploadResult = null;

  try {
    const product = await Product.findById(productId)
      .select("_id name slug brochure")
      .lean();
    if (!product) {
      const error = new Error("Product not found");
      error.statusCode = 404;
      throw error;
    }
    if (!file) {
      const error = new Error("A PDF brochure file is required");
      error.statusCode = 400;
      throw error;
    }
    if (file.size > MAX_BROCHURE_BYTES) {
      const error = new Error("Brochure exceeds the 25 MB size limit");
      error.statusCode = 413;
      throw error;
    }

    const extension = path.extname(file.originalname || "").toLowerCase();
    if (
      extension !== ".pdf" ||
      !["application/pdf", "application/x-pdf"].includes(
        String(file.mimetype || "").toLowerCase(),
      )
    ) {
      const error = new Error("Only PDF brochures are allowed");
      error.statusCode = 415;
      throw error;
    }

    if (!(await validatePdfSignature(file))) {
      const error = new Error("Invalid PDF file signature");
      error.statusCode = 415;
      throw error;
    }

    const oldBrochure =
      product.brochure?.publicId &&
      product.brochure.provider === "cloudinary" &&
      product.brochure.resourceType === "raw" &&
      product.brochure.deliveryType === "authenticated"
        ? product.brochure
        : null;

    try {
      uploadResult = await uploadSecureBrochure({
        filePath: file.path,
        productName: product.name,
      });
    } catch (error) {
      error.statusCode = 502;
      throw error;
    }

    const returnedPublicId = uploadResult.public_id;
    const newBrochure = {
      provider: "cloudinary",
      publicId: returnedPublicId,
      resourceType: "raw",
      deliveryType: "authenticated",
      originalFilename: file.originalname,
      format: "pdf",
      bytes: Number(uploadResult.bytes ?? file.size),
      uploadedAt: new Date(),
    };

    let updated;
    try {
      if (oldBrochure) {
        updated = await Product.findOneAndUpdate(
          { _id: productId, "brochure.publicId": oldBrochure.publicId },
          { $set: { brochure: newBrochure } },
          { new: true, runValidators: true },
        ).lean();
      } else {
        updated = await Product.findOneAndUpdate(
          {
            _id: productId,
            $or: [
              { brochure: null },
              { brochure: { $exists: false } },
              { "brochure.publicId": "" },
            ],
          },
          { $set: { brochure: newBrochure } },
          { new: true, runValidators: true },
        ).lean();
      }
    } catch (error) {
      await deleteAuthenticatedRawAsset(returnedPublicId).catch(
        (cleanupError) =>
          logger.error(
            {
              error: cleanupError?.message,
              publicId: returnedPublicId,
            },
            "Failed to clean up new brochure after MongoDB update failure",
          ),
      );
      error.statusCode = 500;
      throw error;
    }

    if (!updated) {
      await deleteAuthenticatedRawAsset(returnedPublicId).catch(
        (cleanupError) =>
          logger.error(
            {
              error: cleanupError?.message,
              publicId: returnedPublicId,
            },
            "Failed to clean up new brochure after conflicting update",
          ),
      );
      const error = new Error(
        oldBrochure
          ? "The brochure changed while it was being replaced"
          : "The product brochure was changed concurrently",
      );
      error.statusCode = 409;
      throw error;
    }

    if (oldBrochure?.publicId && oldBrochure.publicId !== returnedPublicId) {
      try {
        await deleteAuthenticatedRawAsset(oldBrochure.publicId);
      } catch (error) {
        logger.warn(
          {
            error: error?.message,
            oldPublicId: oldBrochure.publicId,
            productId: String(productId),
          },
          "Orphaned old brochure asset remains after replacement",
        );
      }
    }

    return {
      product: { id: String(updated._id), name: updated.name, slug: updated.slug },
      brochure: safeBrochureMetadata(updated),
    };
  } finally {
    await removeTemporaryFile(file);
    releaseBrochureOperation(productId);
  }
};

export const deleteBrochure = async (productId) => {
  if (!acquireBrochureOperation(productId)) {
    const error = new Error("A brochure operation is already in progress");
    error.statusCode = 409;
    throw error;
  }

  try {
    const product = await Product.findById(productId)
      .select("_id name slug brochure")
      .lean();
    if (!product) {
      const error = new Error("Product not found");
      error.statusCode = 404;
      throw error;
    }
    if (!product.brochure?.publicId) {
      const error = new Error("Product brochure not found");
      error.statusCode = 404;
      throw error;
    }

    const publicId = product.brochure.publicId;
    let deletion;
    try {
      deletion = await deleteAuthenticatedRawAsset(publicId);
    } catch (error) {
      error.statusCode = 502;
      throw error;
    }

    if (!deletion || !["ok", "not found"].includes(deletion.result)) {
      const error = new Error("Cloudinary did not confirm brochure deletion");
      error.statusCode = 502;
      throw error;
    }

    const updated = await Product.findOneAndUpdate(
      { _id: productId, "brochure.publicId": publicId },
      { $unset: { brochure: "" } },
      { new: true, runValidators: true },
    ).lean();

    if (!updated) {
      const error = new Error("The brochure changed while it was being deleted");
      error.statusCode = 409;
      throw error;
    }

    return {
      product: { id: String(updated._id), name: updated.name, slug: updated.slug },
      brochure: null,
    };
  } finally {
    releaseBrochureOperation(productId);
  }
};

