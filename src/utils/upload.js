import path from "path";
import multer from "multer";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ensureFolder = (folder) => {
  if (!fs.existsSync(folder)) {
    fs.mkdirSync(folder, { recursive: true });
  }
};

const safeSubfolder = (subfolder) => {
  const value = String(subfolder || "misc")
    .replace(/\\/g, "/")
    .split("/")
    .map((segment) =>
      segment
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, ""),
    )
    .filter(Boolean)
    .join("/");
  return value || "misc";
};

const storageFor = (subfolder) => {
  const safeFolder = safeSubfolder(subfolder);
  const dest = path.join(__dirname, "..", "public", "uploads", ...safeFolder.split("/"));
  ensureFolder(dest);

  return multer.diskStorage({
    destination: function (req, file, cb) {
      cb(null, dest);
    },
    filename: function (req, file, cb) {
      const ext = path.extname(file.originalname) || "";
      const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
      cb(null, name);
    },
  });
};

export const uploadSingle = (subfolder, fieldName = "image") => {
  const allowed =
    fieldName === "video"
      ? new Set(["video/mp4", "video/webm", "video/quicktime"])
      : new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
  const limit = fieldName === "video" ? 100 * 1024 * 1024 : 10 * 1024 * 1024;
  return multer({
    storage: storageFor(subfolder),
    limits: { fileSize: limit },
    fileFilter: (_req, file, cb) =>
      allowed.has(file.mimetype)
        ? cb(null, true)
        : cb(new Error("Unsupported file type"), false),
  }).single(fieldName);
};

export default { uploadSingle };
