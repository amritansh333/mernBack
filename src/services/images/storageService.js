import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DEFAULT_UPLOADS_ROOT = path.resolve(
  __dirname,
  "../../../public/uploads",
);

export const getUploadsRoot = () =>
  path.resolve(process.env.UPLOADS_ROOT || DEFAULT_UPLOADS_ROOT);

export const ensureDirectory = (directory) => {
  fs.mkdirSync(directory, { recursive: true });
};

export const sanitizeSlug = (value) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

export const sanitizeFilenameBase = (value) =>
  String(value || "image")
    .normalize("NFKC")
    .replace(/\.[^.]*$/, "")
    .replace(/[\/\\\0-\x1F\x7F]/g, "")
    .replace(/[^a-zA-Z0-9._ ()-]+/g, "-")
    .replace(/[\s]+/g, " ")
    .replace(/[-.\s]+$/g, "")
    .trim()
    .slice(0, 100) || "image";

export const getEntityDirectory = (entityType, slug) => {
  const safeSlug = sanitizeSlug(slug);
  if (!safeSlug)
    throw Object.assign(new Error("A valid entity slug is required"), {
      statusCode: 400,
    });
  return path.join(getUploadsRoot(), entityType, safeSlug);
};

export const getEntityUrlPrefix = (entityType, slug) =>
  `/uploads/${entityType}/${encodeURIComponent(sanitizeSlug(slug))}`;

export const createStoredFilename = (originalName, format) => {
  const base = sanitizeFilenameBase(originalName);
  const extension = format === "jpeg" ? "jpg" : format;
  const suffix = crypto.randomBytes(6).toString("hex");
  return `${base}-${suffix}.${extension}`;
};

export const writeImageFile = async ({
  entityType,
  slug,
  originalName,
  format,
  buffer,
}) => {
  const directory = getEntityDirectory(entityType, slug);
  ensureDirectory(directory);
  let filename = createStoredFilename(originalName, format);
  let target = path.join(directory, filename);
  while (fs.existsSync(target)) {
    filename = createStoredFilename(originalName, format);
    target = path.join(directory, filename);
  }
  await fs.promises.writeFile(target, buffer, { flag: "wx" });
  return {
    filename,
    absolutePath: target,
    url: `${getEntityUrlPrefix(entityType, slug)}/${encodeURIComponent(filename)}`,
  };
};

export const deleteStoredImageUrl = async (url) => {
  if (
    !/^\/uploads\/(products|categories|subcategories|brands|blogs|industries)\//.test(
      url || "",
    )
  )
    return;
  const decoded = decodeURIComponent(url).replace(/^\/uploads\//, "");
  const target = path.resolve(getUploadsRoot(), decoded);
  const root = path.resolve(getUploadsRoot());
  if (!target.startsWith(`${root}${path.sep}`)) return;
  if (fs.existsSync(target)) await fs.promises.unlink(target);
};

export const moveEntityDirectory = async (entityType, oldSlug, newSlug) => {
  const oldDirectory = getEntityDirectory(entityType, oldSlug);
  const newDirectory = getEntityDirectory(entityType, newSlug);
  if (oldDirectory === newDirectory) return;
  if (fs.existsSync(newDirectory))
    throw Object.assign(new Error("Target image directory already exists"), {
      statusCode: 409,
    });
  if (!fs.existsSync(oldDirectory)) return;
  await fs.promises.rename(oldDirectory, newDirectory);
};

export const deleteEntityDirectory = async (entityType, slug) => {
  const directory = getEntityDirectory(entityType, slug);
  if (fs.existsSync(directory))
    await fs.promises.rm(directory, { recursive: true, force: true });
};
