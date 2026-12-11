import crypto from "crypto";
import cloudinary from "../../../config/cloudinary.js";
import env from "../../../config/env.js";
import logger from "../../../config/logger.js";

export async function uploadPrivateDrawing(
  buffer,
  originalFilename,
  mimeType,
  metadata = {},
) {
  const id = crypto.randomUUID();
  const safeName = sanitizeFilename(originalFilename).replace(/[ ]+/g, "-");
  const resourceType = mimeType.startsWith("image/") ? "image" : "raw";
  const extension = getExtension(originalFilename);
  const stem = safeName.replace(/\.[^.]+$/, "");
  const publicId = resourceType === "raw" ? `${id}-${stem}` : `${id}-${stem}`;
  try {
    const result = await new Promise((resolve, reject) => {
      let settled = false;
      const stream = cloudinary.uploader.upload_stream(
        {
          resource_type: resourceType,
          type: "authenticated",
          access_mode: "authenticated",
          folder: env.privateStorageFolder,
          public_id: publicId,
          overwrite: false,
          use_filename: false,
          unique_filename: false,
          filename_override: safeName,
          timeout: env.cloudinaryUploadTimeoutMs,
          context: {
            original_filename: safeName,
            original_extension: originalFilename.includes(".")
              ? originalFilename.split(".").pop().toLowerCase()
              : "",
            original_mime_type: mimeType,
            drawing_request_id: String(metadata.drawingRequestId || ""),
            file_id: String(metadata.fileId || ""),
          },
        },
        (error, uploadResult) => {
          if (settled) return;
          settled = true;
          if (error) return reject(error);
          if (!uploadResult?.public_id) {
            const missingResultError = new Error(
              "Cloudinary upload returned no public_id",
            );
            missingResultError.code = "CLOUDINARY_MISSING_PUBLIC_ID";
            return reject(missingResultError);
          }
          resolve(uploadResult);
        },
      );
      stream.on("error", (error) => {
        if (settled) return;
        settled = true;
        reject(error);
      });
      stream.end(buffer);
    });

    return {
      storageProvider: "cloudinary",
      storageKey: result.public_id,
      storedFilename: result.public_id.split("/").pop(),
      resourceType,
    };
  } catch (error) {
    logger.error(
      {
        processingStage: "cloudinary-upload",
        resourceType,
        originalFilename: safeName,
        publicId,
        errorName: error?.name,
        errorMessage: error?.message,
        errorCode: error?.code,
        httpCode: error?.http_code,
        cause:
          error?.cause instanceof Error
            ? {
                name: error.cause.name,
                message: error.cause.message,
                code: error.cause.code,
              }
            : error?.cause,
        err: env.isProduction ? undefined : error,
      },
      "Private Cloudinary drawing upload failed",
    );
    throw error;
  }
}

export async function deletePrivateDrawing(storageKey, resourceType = "raw") {
  try {
    await cloudinary.uploader.destroy(storageKey, {
      resource_type: resourceType,
      type: "authenticated",
      invalidate: true,
    });
  } catch (error) {
    logger.error(
      {
        processingStage: "cloudinary-compensating-cleanup",
        publicId: storageKey,
        resourceType,
        errorName: error?.name,
        errorMessage: error?.message,
        errorCode: error?.code,
        httpCode: error?.http_code,
      },
      "Private Cloudinary drawing cleanup failed",
    );
    throw error;
  }
}

export function createPrivateDownloadUrl(
  storageKey,
  originalFilename,
  mimeType,
  resourceType,
) {
  const extension = String(originalFilename || "").includes(".")
    ? String(originalFilename).split(".").pop().toLowerCase()
    : "";
  const resolvedResourceType =
    resourceType ||
    (String(mimeType || "").startsWith("image/") ? "image" : "raw");
  const format =
    resolvedResourceType === "image"
      ? extension === "jpeg"
        ? "jpg"
        : extension || "jpg"
      : extension === "jpeg"
        ? "jpg"
        : extension || "bin";
  return cloudinary.utils.private_download_url(storageKey, format, {
    resource_type: resolvedResourceType,
    type: "authenticated",
    attachment: true,
    expires_at:
      Math.floor(Date.now() / 1000) + env.privateDownloadExpirySeconds,
    filename: sanitizeFilename(originalFilename),
  });
}

function sanitizeFilename(value) {
  return String(value || "drawing")
    .replace(/[\r\n"]/g, "")
    .replace(/[^\w.\- ()]/g, "_")
    .slice(0, 255);
}

function getExtension(value) {
  const name = String(value || "").trim();
  const index = name.lastIndexOf(".");
  if (index < 0) return "";
  return name.slice(index + 1).toLowerCase();
}
