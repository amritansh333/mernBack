import crypto from "crypto";
import fs from "fs/promises";
import DrawingRequest from "../models/DrawingRequest.js";
import {
  isMeaningfulText,
  normalizeEmail,
  normalizePhone,
  validateEmail,
  validateFullName,
  validatePhone,
} from "../../shared/validation.js";
import {
  MAX_FILES,
  MAX_FILE_SIZE,
  MAX_TOTAL_SIZE,
} from "../middleware/drawingUploadMiddleware.js";
import { validateDrawingFile } from "../validators/drawingRequestValidator.js";
import {
  deletePrivateDrawing,
  uploadPrivateDrawing,
} from "./privateDrawingStorageService.js";
import env from "../../../config/env.js";
import logger from "../../../config/logger.js";
import mongoose from "mongoose";

export const createDrawingRequest = async ({
  fullName,
  company,
  email,
  phone,
  notes,
  honeypot,
  faxNumber,
  files,
  bodyFields,
  tempUploadDirectory,
  idempotencyKey,
  correlationId,
}) => {
  const storedFiles = [];
  const resolvedCorrelationId = correlationId || crypto.randomUUID();
  try {
    logger.info(
      { correlationId: resolvedCorrelationId, stage: "honeypot-validation" },
      "Drawing request processing stage",
    );
    if (
      (typeof honeypot === "string" && honeypot.trim()) ||
      (typeof faxNumber === "string" && faxNumber.trim())
    ) {
      const error = new Error("Submission rejected");
      error.statusCode = 400;
      throw error;
    }

    const allowedFields = new Set([
      "fullName",
      "company",
      "email",
      "phone",
      "notes",
      "honeypot",
      "faxNumber",
    ]);
    if (Object.keys(bodyFields || {}).some((key) => !allowedFields.has(key))) {
      const error = new Error("Unexpected multipart fields are not allowed");
      error.statusCode = 400;
      throw error;
    }

    const payload = {
      fullName: String(fullName || "").trim(),
      company: String(company || "").trim(),
      email: normalizeEmail(email),
      phone: normalizePhone(phone),
      notes: String(notes || "").trim(),
    };
    const errors = [];
    if (!validateFullName(payload.fullName))
      errors.push({ field: "fullName", message: "Invalid full name" });
    if (!isMeaningfulText(payload.company, 1) || payload.company.length > 150)
      errors.push({ field: "company", message: "Invalid company" });
    if (!validateEmail(payload.email))
      errors.push({ field: "email", message: "A valid email is required" });
    if (!validatePhone(payload.phone))
      errors.push({ field: "phone", message: "Invalid phone number" });
    if (payload.notes.length > 5000)
      errors.push({ field: "notes", message: "Notes exceed 5000 characters" });

    const normalizedFiles = Array.isArray(files) ? files : [];
    if (normalizedFiles.length < 1)
      errors.push({
        field: "drawings",
        message: "At least one drawing is required",
      });
    if (normalizedFiles.length > MAX_FILES)
      errors.push({
        field: "drawings",
        message: "No more than 5 drawings are allowed",
      });
    if (normalizedFiles.some((file) => file.size === 0))
      errors.push({
        field: "drawings",
        message: "Empty files are not allowed",
      });
    if (normalizedFiles.some((file) => file.size > MAX_FILE_SIZE))
      errors.push({
        field: "drawings",
        message: "Individual files must not exceed 50 MB",
      });
    if (
      normalizedFiles.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_SIZE
    )
      errors.push({
        field: "drawings",
        message: "Total upload size must not exceed 250 MB",
      });
    const names = normalizedFiles.map((file) =>
      String(file.originalname || "")
        .trim()
        .toLowerCase(),
    );
    if (new Set(names).size !== names.length)
      errors.push({
        field: "drawings",
        message: "Duplicate file names are not allowed",
      });
    if (errors.length) {
      const error = new Error("Validation failed");
      error.statusCode = 422;
      error.errors = errors;
      throw error;
    }

    logger.info(
      {
        correlationId: resolvedCorrelationId,
        stage: "validation",
        fileCount: normalizedFiles.length,
        totalFileSize: normalizedFiles.reduce(
          (sum, file) => sum + file.size,
          0,
        ),
      },
      "Drawing request files validation started",
    );

    const duplicateFingerprint = createDrawingFingerprint(
      payload,
      normalizedFiles,
      idempotencyKey,
    );
    if (typeof idempotencyKey === "string" && idempotencyKey.trim()) {
      const existingByKey = await DrawingRequest.findOne({
        idempotencyKey: idempotencyKey.trim(),
      }).lean();
      if (existingByKey) {
        const error = new Error("Duplicate drawing request submitted recently");
        error.statusCode = 409;
        throw error;
      }
    }
    const recentDuplicate = await DrawingRequest.findOne({
      duplicateFingerprint,
      createdAt: {
        $gte: new Date(Date.now() - env.duplicateSubmissionWindowMs),
      },
    }).lean();
    if (recentDuplicate) {
      const error = new Error("Duplicate drawing request submitted recently");
      error.statusCode = 409;
      throw error;
    }

    const drawingRequestIdForUpload = new mongoose.Types.ObjectId();
    for (const file of normalizedFiles) {
      try {
        const metadata = await validateDrawingFile(file);
        logger.info(
          {
            correlationId: resolvedCorrelationId,
            stage: "file-validation",
            originalFilename: metadata.originalFilename,
            detectedMimeType: metadata.detectedMimeType,
            fileSize: metadata.fileSize,
            validationResult: "validated",
          },
          "Drawing file validated",
        );

        logger.info(
          {
            correlationId: resolvedCorrelationId,
            processingStage: "file-read-started",
            originalFilename: metadata.originalFilename,
            detectedMimeType: metadata.detectedMimeType,
            fileSize: metadata.fileSize,
          },
          "Reading validated drawing file",
        );
        const buffer = await fs.readFile(file.path);
        logger.info(
          {
            correlationId: resolvedCorrelationId,
            processingStage: "file-buffer-verified",
            originalFilename: metadata.originalFilename,
            detectedMimeType: metadata.detectedMimeType,
            fileSize: buffer.length,
            bufferVerified: Buffer.isBuffer(buffer),
          },
          "Drawing file buffer verified",
        );
        const fileId = crypto.randomUUID();
        logger.info(
          {
            correlationId: resolvedCorrelationId,
            processingStage: "cloudinary-upload-started",
            originalFilename: metadata.originalFilename,
            detectedMimeType: metadata.detectedMimeType,
            fileSize: buffer.length,
          },
          "Starting private Cloudinary drawing upload",
        );
        const storage = await uploadPrivateDrawing(
          buffer,
          metadata.originalFilename,
          metadata.detectedMimeType,
          { fileId, drawingRequestId: drawingRequestIdForUpload },
        );
        storedFiles.push({
          fileId,
          originalFilename: metadata.originalFilename,
          storedFilename: storage.storedFilename,
          storageProvider: storage.storageProvider,
          storageKey: storage.storageKey,
          resourceType: storage.resourceType,
          detectedMimeType: metadata.detectedMimeType,
          extension: metadata.extension,
          fileSize: metadata.fileSize,
          checksum: metadata.checksum,
          validationStatus: "Validated",
          uploadedAt: new Date(),
        });
        logger.info(
          {
            correlationId: resolvedCorrelationId,
            processingStage: "cloudinary-upload-completed",
            originalFilename: metadata.originalFilename,
            resourceType: storage.resourceType,
            uploadResult: "uploaded",
            publicId: storage.storageKey,
            storedFilename: storage.storedFilename,
          },
          "Drawing file uploaded securely",
        );
        logger.info(
          {
            correlationId: resolvedCorrelationId,
            processingStage: "cloudinary-metadata-received",
            originalFilename: metadata.originalFilename,
            resourceType: storage.resourceType,
            publicId: storage.storageKey,
          },
          "Private Cloudinary metadata received",
        );
      } catch (error) {
        logger.error(
          {
            err: env.isProduction ? undefined : error,
            correlationId: resolvedCorrelationId,
            processingStage: "file-processing",
            stage: "file-processing",
            originalFilename: file.originalname,
            fileSize: file.size,
            errorCode: error.code || error.name || "VALIDATION_OR_UPLOAD_ERROR",
            errorName: error.name,
            errorMessage: error.message,
            httpCode: error.http_code,
            cause:
              error.cause instanceof Error
                ? {
                    name: error.cause.name,
                    message: error.cause.message,
                    code: error.cause.code,
                  }
                : error.cause,
          },
          "Drawing file processing failed",
        );
        throw error;
      }
    }

    try {
      logger.info(
        {
          correlationId: resolvedCorrelationId,
          processingStage: "database-document-preparation",
          fileCount: storedFiles.length,
        },
        "Preparing DrawingRequest MongoDB document",
      );
      const drawingRequest = await DrawingRequest.create({
        _id: drawingRequestIdForUpload,
        ...payload,
        duplicateFingerprint,
        idempotencyKey:
          typeof idempotencyKey === "string" && idempotencyKey.trim()
            ? idempotencyKey.trim()
            : null,
        status: "New",
        files: storedFiles,
      });
      logger.info(
        {
          correlationId: resolvedCorrelationId,
          stage: "mongo-persistence",
          drawingRequestId: drawingRequest._id,
          fileCount: storedFiles.length,
          persistenceResult: "created",
        },
        "Drawing request persisted",
      );
      return drawingRequest;
    } catch (error) {
      if (error?.code === 11000) {
        const duplicateError = new Error(
          "Duplicate drawing request submitted recently",
        );
        duplicateError.statusCode = 409;
        throw duplicateError;
      }
      logger.error(
        {
          err: env.isProduction ? undefined : error,
          correlationId: resolvedCorrelationId,
          stage: "mongo-persistence",
          processingStage: "mongo-persistence",
          fileCount: storedFiles.length,
          errorCode: error?.code || error?.name || "MONGO_CREATE_ERROR",
          errorName: error?.name,
          errorMessage: error?.message,
          mongoCode: error?.code,
          cause:
            error?.cause instanceof Error
              ? {
                  name: error.cause.name,
                  message: error.cause.message,
                  code: error.cause.code,
                }
              : error?.cause,
        },
        "Drawing request persistence failed",
      );
      throw error;
    }
  } catch (error) {
    if (storedFiles.length > 0) {
      const cleanupResults = await Promise.allSettled(
        storedFiles.map((file) =>
          deletePrivateDrawing(file.storageKey, file.resourceType),
        ),
      );
      const cleanupFailures = cleanupResults.filter(
        (result) => result.status === "rejected",
      ).length;
      logger.warn(
        {
          correlationId: resolvedCorrelationId,
          stage: "cloudinary-compensating-cleanup",
          cleanedAssetCount: storedFiles.length - cleanupFailures,
          cleanupFailureCount: cleanupFailures,
        },
        "Drawing request compensating cleanup completed",
      );
    }
    logger.error(
      {
        correlationId: resolvedCorrelationId,
        stage: "request-failed",
        sanitizedErrorCode:
          error?.code || error?.name || "DRAWING_REQUEST_ERROR",
        statusCode: error?.statusCode || 500,
      },
      "Drawing request submission failed",
    );
    throw error;
  } finally {
    if (tempUploadDirectory) {
      try {
        await fs.rm(tempUploadDirectory, { recursive: true, force: true });
        logger.info(
          {
            correlationId: resolvedCorrelationId,
            stage: "temporary-file-cleanup",
            cleanupResult: "completed",
          },
          "Temporary drawing upload files cleaned up",
        );
      } catch (cleanupError) {
        logger.warn(
          {
            correlationId: resolvedCorrelationId,
            stage: "temporary-file-cleanup",
            cleanupResult: "failed",
            sanitizedErrorCode:
              cleanupError?.code || cleanupError?.name || "CLEANUP_ERROR",
          },
          "Temporary drawing upload cleanup failed",
        );
      }
    }
  }
};

function createDrawingFingerprint(payload, files, idempotencyKey) {
  if (typeof idempotencyKey === "string" && idempotencyKey.trim()) {
    return crypto
      .createHash("sha256")
      .update(`idempotency:${idempotencyKey.trim()}`)
      .digest("hex");
  }
  const normalized = {
    email: payload.email,
    phone: payload.phone,
    fullName: payload.fullName.trim().toLowerCase(),
    company: payload.company.trim().toLowerCase(),
    notes: payload.notes.trim().toLowerCase().replace(/\s+/g, " "),
    files: (files || [])
      .map((file) => ({
        name: String(file.originalname || "")
          .trim()
          .toLowerCase(),
        size: Number(file.size || 0),
      }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.size - b.size),
  };
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex");
}

export default { createDrawingRequest };
