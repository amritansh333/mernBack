import * as repo from "./repository.js";
import { serializeProduct, serializeList } from "./serializer.js";
import { validatePagination, validateSort } from "./validator.js";
import Brochure from "../../brochures/models/Brochure.js";
import mongoose from "mongoose";
import {
  moveEntityImages,
  deleteEntityImages,
} from "../../../services/images/entityImageService.js";

const buildQueryFromReq = (req) => {
  const q = {};
  const {
    search,
    brand,
    category,
    subCategory,
    material,
    industry,
    experience,
    isVisible,
  } = req.query;
  if (search) {
    q.$or = [
      { name: { $regex: search, $options: "i" } },
      { slug: { $regex: search, $options: "i" } },
      { "seo.metaTitle": { $regex: search, $options: "i" } },
      { description: { $elemMatch: { $regex: search, $options: "i" } } },
    ];
  }
  if (brand) q.brand = brand;
  if (category) q.category = category;
  if (subCategory) q.subCategory = subCategory;
  if (experience) q.experience = experience;
  if (isVisible !== undefined) q.isVisible = isVisible === "true";
  if (material) q.materials = { $in: [material] };
  if (industry) q.industries = { $in: [industry] };
  return q;
};

const validateBrochureAssociation = async (payload) => {
  if (!Object.prototype.hasOwnProperty.call(payload, "brochureId")) return;
  if (payload.brochureId === null || payload.brochureId === "") {
    payload.brochureId = null;
    return;
  }
  if (!mongoose.Types.ObjectId.isValid(payload.brochureId)) {
    throw { status: 400, message: "Invalid brochureId" };
  }
  const brochure = await Brochure.findById(payload.brochureId).lean();
  if (!brochure) throw { status: 400, message: "Brochure not found" };
  if (!brochure.isActive)
    throw { status: 400, message: "Inactive brochure cannot be assigned" };
};

export const listProducts = async (req) => {
  const { page, limit } = validatePagination(req.query);
  const sortObj = validateSort(req.query.sort, "createdAt:desc");
  const sort = { [sortObj.field]: sortObj.dir };

  const query = buildQueryFromReq(req);
  const [total, items] = await Promise.all([
    repo.count(query),
    repo.find(query, {
      sort,
      skip: (page - 1) * limit,
      limit,
      populate: [
        "category",
        "subCategory",
        "brand",
        "materials",
        "industries",
        "brochureId",
      ],
    }),
  ]);

  return {
    items: serializeList(items),
    meta: { page, limit, total, pages: Math.ceil(total / limit) },
  };
};

export const getProduct = async (id) => {
  const item = await repo.findById(id, [
    "category",
    "subCategory",
    "brand",
    "materials",
    "industries",
    "brochureId",
  ]);
  if (!item) return null;
  const enquiries = await repo.findEnquiriesByProductName(item.name, 5);
  return { item: serializeProduct(item), enquiries };
};

export const createProduct = async (payload, file) => {
  await validateBrochureAssociation(payload);
  if (file) payload.image = `/uploads/products/${file.filename}`;
  if (payload.slug) {
    const exists = await repo.findOne({ slug: payload.slug });
    if (exists) throw { status: 400, message: "Duplicate slug" };
  }
  const created = await repo.create(payload);
  const doc = await repo.findById(created._id, [
    "category",
    "subCategory",
    "brand",
    "materials",
    "industries",
    "brochureId",
  ]);
  return serializeProduct(doc);
};

export const updateProduct = async (id, payload, file) => {
  await validateBrochureAssociation(payload);
  delete payload.images;
  delete payload.primaryImageId;
  const current = await repo.findById(id);
  const oldSlug = current?.slug;
  if (file) payload.image = `/uploads/products/${file.filename}`;
  if (payload.slug) {
    const existing = await repo.findOne({
      slug: payload.slug,
      _id: { $ne: id },
    });
    if (existing) throw { status: 400, message: "Duplicate slug" };
  }
  if (payload.slug && oldSlug && payload.slug !== oldSlug) {
    await moveEntityImages("products", oldSlug, payload.slug);
  }
  let updated;
  try {
    updated = await repo.updateById(id, payload);
  } catch (error) {
    if (payload.slug && oldSlug && payload.slug !== oldSlug) {
      await moveEntityImages("products", payload.slug, oldSlug).catch(() => {});
    }
    throw error;
  }
  if (!updated) {
    if (payload.slug && oldSlug && payload.slug !== oldSlug) {
      await moveEntityImages("products", payload.slug, oldSlug).catch(() => {});
    }
    throw { status: 404, message: "Product not found" };
  }
  const doc = await repo.findById(id, [
    "category",
    "subCategory",
    "brand",
    "materials",
    "industries",
    "brochureId",
  ]);
  return serializeProduct(doc);
};

export const deleteProduct = async (id) => {
  const removed = await repo.deleteById(id);
  if (!removed) throw { status: 404, message: "Product not found" };
  await deleteEntityImages("products", removed.slug);
  return removed;
};

export const bulkDelete = async (ids) => {
  if (!Array.isArray(ids) || ids.length === 0)
    throw { status: 400, message: "ids[] required" };
  return repo.deleteMany(ids);
};

export const bulkStatusUpdate = async (ids, isVisible) => {
  if (!Array.isArray(ids) || ids.length === 0)
    throw { status: 400, message: "ids[] required" };
  if (typeof isVisible !== "boolean")
    throw { status: 400, message: "isVisible boolean required" };
  return repo.updateMany(ids, { isVisible });
};

export default {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  bulkDelete,
  bulkStatusUpdate,
};
