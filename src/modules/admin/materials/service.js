import Product from "../../../models/Product.js";
import * as repo from "./repository.js";
import * as productsRepo from "../products/repository.js";
import { serializeMaterial, serializeList } from "./serializer.js";
import { validatePagination } from "./validator.js";

export const listMaterials = async (req) => {
  const { page, limit } = validatePagination(req.query);
  const sortParam = req.query.sort || "name:asc";
  const [sortField, sortDir] = sortParam.split(":");
  const allowedSortFields = new Set([
    "name",
    "slug",
    "brand",
    "description",
    "order",
    "createdAt",
    "updatedAt",
  ]);
  const sort = {
    [allowedSortFields.has(sortField) ? sortField : "name"]:
      sortDir === "desc" ? -1 : 1,
  };

  const q = {};
  if (req.query.search) {
    const search = req.query.search.trim();
    if (search) {
      q.$or = [
        { name: { $regex: search, $options: "i" } },
        { slug: { $regex: search, $options: "i" } },
        { brand: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
      ];
    }
  }

  const [total, items] = await Promise.all([
    repo.count(q),
    repo.find(q, { sort, skip: (page - 1) * limit, limit }),
  ]);

  const withMeta = await Promise.all(
    items.map(async (m) => {
      const productCount = await productsRepo.count({ materials: m._id });
      return { ...m, productCount };
    }),
  );

  return {
    items: withMeta.map(serializeMaterial),
    meta: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

export const getMaterial = async (id) => {
  const item = await repo.findById(id);
  if (!item) return null;
  const linkedProducts = await Product.find({ materials: item._id })
    .limit(20)
    .lean();
  return { item: serializeMaterial(item), linkedProducts };
};

export const createMaterial = async (payload) => {
  const normalized = normalizePayload(payload);
  if (normalized.slug) {
    const exists = await repo.findOne({ slug: normalized.slug });
    if (exists) throw { status: 400, message: "Duplicate slug" };
  }
  const created = await repo.create(normalized);
  return serializeMaterial(created.toObject ? created.toObject() : created);
};

export const updateMaterial = async (id, payload) => {
  const normalized = normalizePayload(payload);
  if (normalized.slug) {
    const existing = await repo.findOne({
      slug: normalized.slug,
      _id: { $ne: id },
    });
    if (existing) throw { status: 400, message: "Duplicate slug" };
  }
  const updated = await repo.updateById(id, normalized, {
    new: true,
    runValidators: true,
  });
  if (!updated) throw { status: 404, message: "Material not found" };
  return serializeMaterial(updated);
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
  if (normalized.slug) {
    normalized.path = `/materials/${normalized.slug}`;
  }
  if (Array.isArray(normalized.desc)) {
    normalized.desc = normalized.desc.filter(
      (value) => typeof value === "string" && value.trim(),
    );
  }
  if (Array.isArray(normalized.keyProperties)) {
    normalized.keyProperties = normalized.keyProperties.filter(
      (value) => typeof value === "string" && value.trim(),
    );
  }
  if (normalized.seo && Array.isArray(normalized.seo.keywords)) {
    normalized.seo = {
      ...normalized.seo,
      keywords: normalized.seo.keywords.filter(
        (value) => typeof value === "string" && value.trim(),
      ),
    };
  }
  if (normalized.order !== undefined && normalized.order !== "") {
    normalized.order = Number(normalized.order);
  }
  return normalized;
};

export const deleteMaterial = async (id) => {
  const removed = await repo.deleteById(id);
  if (!removed) throw { status: 404, message: "Material not found" };
  return removed;
};

export const bulkDelete = async (ids) => {
  if (!Array.isArray(ids) || ids.length === 0)
    throw { status: 400, message: "ids[] required" };
  return repo.deleteMany(ids);
};

export default {
  listMaterials,
  getMaterial,
  createMaterial,
  updateMaterial,
  deleteMaterial,
  bulkDelete,
};
