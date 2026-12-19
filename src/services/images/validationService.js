import sharp from "sharp";

const MIME_TYPES = new Map([
  ["image/webp", "webp"],
  ["image/jpeg", "jpeg"],
  ["image/png", "png"],
]);
const ALLOWED_EXTENSIONS = new Set([".webp", ".jpeg", ".jpg", ".png"]);

export const validateImageBuffer = async (file) => {
  const originalName = String(file?.originalname || "");
  const mimetype = String(file?.mimetype || "").toLowerCase();
  const extension = originalName.toLowerCase().match(/\.[^.]+$/)?.[0] || "";

  if (!MIME_TYPES.has(mimetype))
    throw Object.assign(new Error("Unsupported image MIME type"), {
      statusCode: 415,
    });
  if (!ALLOWED_EXTENSIONS.has(extension))
    throw Object.assign(new Error("Unsupported image extension"), {
      statusCode: 415,
    });

  if (file.size > Number(process.env.IMAGE_MAX_BYTES || 10 * 1024 * 1024)) {
    throw Object.assign(new Error("Image exceeds the configured size limit"), {
      statusCode: 413,
    });
  }

  let metadata;
  try {
    metadata = await sharp(file.buffer, { failOn: "error" }).metadata();
  } catch {
    throw Object.assign(new Error("Invalid or unreadable image content"), {
      statusCode: 415,
    });
  }
  const format = MIME_TYPES.get(mimetype);
  const sharpFormat = metadata.format;
  if (
    (format === "jpeg" && sharpFormat !== "jpeg") ||
    (format === "png" && sharpFormat !== "png") ||
    (format === "webp" && sharpFormat !== "webp")
  ) {
    throw Object.assign(
      new Error("Image extension, MIME type, and content do not match"),
      { statusCode: 415 },
    );
  }
  if (!metadata.width || !metadata.height) {
    throw Object.assign(new Error("Invalid image dimensions"), {
      statusCode: 415,
    });
  }

  return {
    format: format === "jpeg" && extension === ".jpg" ? "jpg" : format,
    mimeType: mimetype,
    size: file.size,
    width: metadata.width,
    height: metadata.height,
  };
};
