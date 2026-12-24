import * as repo from "./repository.js";
import {
  serializeBrand,
  serializeBrandDetail,
  serializeList,
} from "./serializer.js";
import { validatePagination } from "../categories/validator.js";
import {
  moveEntityImages,
  deleteEntityImages,
} from "../../../services/images/entityImageService.js";

export const listBrands = async (req) => {
  const { page, limit } = validatePagination(req.query);
  const sortParam = req.query.sort || "name:asc";
  const [sortField, sortDir] = sortParam.split(":");
  const sort = { [sortField || "name"]: sortDir === "desc" ? -1 : 1 };

  const q = {};
  if (req.query.search) {
    q.$or = [
      { name: { $regex: req.query.search, $options: "i" } },
      { slug: { $regex: req.query.search, $options: "i" } },
    ];
  }
  if (req.query.subCategory) q.subCategory = req.query.subCategory;
  if (req.query.material) q.materials = req.query.material;
  if (req.query.experience) q.experience = req.query.experience;

  const [total, items] = await Promise.all([
    repo.count(q),
    repo.find(q, { sort, skip: (page - 1) * limit, limit }),
  ]);
  return {
    items: items.map(serializeBrand),
    meta: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

export const getBrand = async (id) => {
  const item = await repo.findById(id, [
    { path: "subCategory", select: "name slug" },
    { path: "materials", select: "name slug" },
  ]);
  if (!item) return null;
  return { item: serializeBrandDetail(item) };
};

export const createBrand = async (payload) => {
  const normalized = normalizePayload(payload);
  if (normalized.slug) {
    const exists = await repo.findOne({ slug: normalized.slug });
    if (exists) throw { status: 400, message: "Duplicate slug" };
  }
  const created = await repo.create(normalized);
  return serializeBrand(created.toObject ? created.toObject() : created);
};

export const updateBrand = async (id, payload) => {
  const current = await repo.findById(id);
  const normalized = normalizePayload(payload);
  delete normalized.images;
  delete normalized.primaryImageId;
  const oldSlug = current?.slug;
  if (normalized.slug) {
    const existing = await repo.findOne({
      slug: normalized.slug,
      _id: { $ne: id },
    });
    if (existing) throw { status: 400, message: "Duplicate slug" };
  }
  if (normalized.slug && oldSlug && normalized.slug !== oldSlug)
    await moveEntityImages("brands", oldSlug, normalized.slug);
  let updated;
  try {
    updated = await repo.updateById(id, normalized);
  } catch (error) {
    if (normalized.slug && oldSlug && normalized.slug !== oldSlug)
      await moveEntityImages("brands", normalized.slug, oldSlug).catch(() => {});
    throw error;
  }
  if (!updated) {
    if (normalized.slug && oldSlug && normalized.slug !== oldSlug)
      await moveEntityImages("brands", normalized.slug, oldSlug).catch(() => {});
    throw { status: 404, message: "Brand not found" };
  }
  return serializeBrand(updated);
};

const normalizePayload = (payload) => {
  const normalized = { ...payload };
  if (typeof normalized.slug === "string") {
    normalized.slug = normalized.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }
  if (typeof normalized.description === "string") {
    normalized.description = normalized.description
      .split(/\n/)
      .map((entry) => entry.trim())
      .filter(Boolean);
  } else if (Array.isArray(normalized.description)) {
    normalized.description = normalized.description
      .filter((entry) => typeof entry === "string")
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  if (normalized.order !== undefined && normalized.order !== "") {
    normalized.order = Number(normalized.order);
  }
  if (Array.isArray(normalized.materials)) {
    normalized.materials = normalized.materials
      .map((entry) => (typeof entry === "object" ? entry.id || entry._id : entry))
      .filter(Boolean);
  }
  if (
    normalized.subCategory &&
    typeof normalized.subCategory === "object"
  ) {
    normalized.subCategory =
      normalized.subCategory.id || normalized.subCategory._id || "";
  }
  return normalized;
};

export const deleteBrand = async (id) => {
  const removed = await repo.deleteById(id);
  if (!removed) throw { status: 404, message: "Brand not found" };
  await deleteEntityImages("brands", removed.slug);
  return removed;
};

export const bulkDelete = async (ids) => {
  if (!Array.isArray(ids) || ids.length === 0)
    throw { status: 400, message: "ids[] required" };
  return repo.deleteMany(ids);
};

export default {
  listBrands,
  getBrand,
  createBrand,
  updateBrand,
  deleteBrand,
  bulkDelete,
};
