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
  if (req.query.search) q.name = { $regex: req.query.search, $options: "i" };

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
  if (payload.slug) {
    const exists = await repo.findOne({ slug: payload.slug });
    if (exists) throw { status: 400, message: "Duplicate slug" };
  }
  const created = await repo.create(payload);
  return serializeBrand(created.toObject ? created.toObject() : created);
};

export const updateBrand = async (id, payload) => {
  const current = await repo.findById(id);
  delete payload.images;
  delete payload.primaryImageId;
  const oldSlug = current?.slug;
  if (payload.slug) {
    const existing = await repo.findOne({
      slug: payload.slug,
      _id: { $ne: id },
    });
    if (existing) throw { status: 400, message: "Duplicate slug" };
  }
  if (payload.slug && oldSlug && payload.slug !== oldSlug)
    await moveEntityImages("brands", oldSlug, payload.slug);
  let updated;
  try {
    updated = await repo.updateById(id, payload);
  } catch (error) {
    if (payload.slug && oldSlug && payload.slug !== oldSlug)
      await moveEntityImages("brands", payload.slug, oldSlug).catch(() => {});
    throw error;
  }
  if (!updated) {
    if (payload.slug && oldSlug && payload.slug !== oldSlug)
      await moveEntityImages("brands", payload.slug, oldSlug).catch(() => {});
    throw { status: 404, message: "Brand not found" };
  }
  return serializeBrand(updated);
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
