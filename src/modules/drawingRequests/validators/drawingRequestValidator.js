import crypto from "crypto";
import fs from "fs/promises";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import path from "path";

export const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".docx",
]);

const types = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const startsWithPdf = (buffer) =>
  buffer.subarray(0, 1024).toString("latin1").includes("%PDF-");

export async function validateDrawingFile(file) {
  if (!file) throw createError("Invalid upload", 400);
  const buffer = Buffer.isBuffer(file.buffer)
    ? file.buffer
    : file.buffer instanceof Uint8Array
      ? Buffer.from(file.buffer)
      : file.path
        ? await fs.readFile(file.path)
        : null;
  if (!Buffer.isBuffer(buffer)) throw createError("Invalid upload", 400);
  if (buffer.length === 0)
    throw createError("Empty files are not allowed", 400);

  const originalName = path.basename(String(file.originalname || "").trim());
  if (
    !originalName ||
    originalName.includes("\0") ||
    originalName !== file.originalname
  ) {
    throw createError("Invalid file name", 400);
  }
  const extension = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(extension))
    throw createError(`Unsupported file type: ${originalName}`, 415);

  const checksum = crypto.createHash("sha256").update(buffer).digest("hex");
  let detectedMimeType;

  if (extension === ".pdf") {
    if (!startsWithPdf(buffer)) throw createError("Malformed PDF file", 415);
    try {
      const document = await PDFDocument.load(buffer, {
        updateMetadata: false,
        ignoreEncryption: false,
      });
      if (document.isEncrypted) throw new Error("encrypted");
      if (document.getPageCount() < 1) throw new Error("no-pages");
    } catch {
      throw createError("Malformed or encrypted PDF file", 415);
    }
    detectedMimeType = types[extension];
  } else if (
    extension === ".png" ||
    extension === ".jpg" ||
    extension === ".jpeg"
  ) {
    const pngSignature = bufferStarts(
      buffer,
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    );
    const jpegSignature = hasValidJpegSignature(buffer);
    if (extension === ".png" && !pngSignature)
      throw createError("Malformed PNG file", 415);
    if ((extension === ".jpg" || extension === ".jpeg") && !jpegSignature)
      throw createError("Malformed JPEG file", 415);
    try {
      const metadata = await sharp(buffer).metadata();
      if (extension === ".png" && metadata.format !== "png")
        throw new Error("format mismatch");
      if (
        (extension === ".jpg" || extension === ".jpeg") &&
        metadata.format !== "jpeg"
      )
        throw new Error("format mismatch");
      await sharp(buffer)
        .rotate()
        .timeout({ seconds: 30 })
        .toColourspace("srgb")
        .raw()
        .toBuffer();
    } catch (error) {
      const label = extension === ".png" ? "PNG" : "JPEG";
      throw createError(`Corrupted or unsupported ${label} image file`, 415);
    }
    detectedMimeType = types[extension];
  } else {
    detectedMimeType = types[extension];
    await validateDocx(buffer);
  }

  return {
    originalFilename: originalName,
    extension: extension.slice(1),
    detectedMimeType,
    fileSize: buffer.length,
    checksum,
  };
}

function bufferStarts(buffer, bytes) {
  return bytes.every((value, index) => buffer[index] === value);
}

function hasValidJpegSignature(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8)
    return false;

  const endMarkerOffset = buffer.lastIndexOf(Buffer.from([0xff, 0xd9]));
  return endMarkerOffset >= 2;
}

async function validateDocx(buffer) {
  let zip;
  try {
    zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
  } catch {
    throw createError("Malformed DOCX archive", 415);
  }

  const entries = Object.values(zip.files);
  if (entries.length < 3 || entries.length > 1000)
    throw createError("Invalid DOCX structure", 415);
  if (!zip.file("[Content_Types].xml") || !zip.file("word/document.xml")) {
    throw createError("Invalid DOCX OOXML structure", 415);
  }

  let uncompressedSize = 0;
  for (const entry of entries) {
    if (entry.dir) continue;
    if (
      entry.name.startsWith("/") ||
      entry.name.includes("..") ||
      entry.name.includes("\\") ||
      entry.name.includes("\0")
    ) {
      throw createError("Unsafe DOCX archive path", 415);
    }
    const lowerName = entry.name.toLowerCase();
    if (
      lowerName.endsWith(".exe") ||
      lowerName.endsWith(".dll") ||
      lowerName.endsWith(".js") ||
      lowerName.endsWith(".hta") ||
      lowerName.endsWith(".vbs") ||
      lowerName.includes("vba")
    ) {
      throw createError("Prohibited executable content in DOCX", 415);
    }
    const entryBuffer = await entry.async("uint8array");
    uncompressedSize += entryBuffer.length;
    if (uncompressedSize > 150 * 1024 * 1024) {
      throw createError("DOCX uncompressed size limit exceeded", 413);
    }
  }
  if (uncompressedSize > 150 * 1024 * 1024)
    throw createError("DOCX uncompressed size limit exceeded", 413);
  if (buffer.length > 0 && uncompressedSize / buffer.length > 100) {
    throw createError("Possible DOCX compression bomb", 415);
  }

  for (const xmlName of ["[Content_Types].xml", "word/document.xml"]) {
    const xml = await zip.file(xmlName).async("string");
    if (/<!DOCTYPE|<!ENTITY|SYSTEM\s|PUBLIC\s/i.test(xml)) {
      throw createError("Unsafe XML found in DOCX", 415);
    }
  }
}

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}
