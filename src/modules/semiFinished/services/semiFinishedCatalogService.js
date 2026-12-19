import mongoose from "mongoose";
import Brand from "../../../models/Brand.js";
import Category from "../../../models/Category.js";
import Product from "../../../models/Product.js";
import SubCategory from "../../../models/SubCategory.js";
import { PRODUCT_EXPERIENCES } from "../../../constants/productExperiences.js";
import { normalizeGallery } from "../../../services/images/entityImageService.js";

const semiFinishedFilter = {
  experience: PRODUCT_EXPERIENCES.SEMI_FINISHED,
};

const legacyProductProjection =
  "-experience -category -subCategory -path -downloads -seo -isVisible";

const withBrochureAvailability = (product) => {
  if (!product) return product;
  const brochure =
    product.brochureId && typeof product.brochureId === "object"
      ? product.brochureId
      : null;
  const safeProduct = {
    ...product,
    brochureId: brochure
      ? String(brochure._id)
      : product.brochureId
        ? String(product.brochureId)
        : null,
    brochureInfo:
      brochure && brochure.isActive !== false
        ? { name: brochure.name, description: brochure.description || "" }
        : null,
    hasBrochure: Boolean(brochure && brochure.isActive !== false),
  };
  return safeProduct;
};

const withNormalizedGallery = (entity) => {
  if (!entity) return entity;
  const gallery = normalizeGallery(entity);
  return {
    ...entity,
    images: gallery.images,
    primaryImageId: gallery.primaryImageId,
  };
};

/**
 * Returns legacy category documents for the original category endpoint.
 */
export const getAllCategories = () =>
  Category.find()
    .lean()
    .then((items) =>
      items.map((item) => ({
        ...item,
      })),
    );

/**
 * Returns categories visible in the Semi Finished product experience.
 */
export const getSemiFinishedCategories = () =>
  Category.find(semiFinishedFilter)
    .sort({ order: 1, name: 1 })
    .lean()
    .then((items) =>
      items.map((item) => ({
        ...item,
      })),
    );

export const getCategoryBySlug = async (slug) => {
  const item = await Category.findOne({ slug }).lean();
  return item ? item : null;
};

/**
 * Returns Semi Finished subcategories for a legacy category ObjectId.
 */
export const getSubCategoriesByCategoryId = (categoryId) =>
  SubCategory.find({
    category: new mongoose.Types.ObjectId(categoryId),
  })
    .sort({ order: 1 })
    .lean()
    .then((items) =>
      items.map((item) => ({
        ...withNormalizedGallery(item),
      })),
    );

export const getSubCategoriesByCategorySlug = async (slug) => {
  const category = await Category.findOne({ slug }).select("_id").lean();

  if (!category) {
    return null;
  }

  const subcategories = await SubCategory.find({
    category: category._id,
  })
    .sort({ order: 1 })
    .lean();

  return {
    category,
    subcategories: subcategories.map((item) => ({
      ...withNormalizedGallery(item),
    })),
  };
};

/**
 * Returns Semi Finished brands for a legacy subcategory ObjectId.
 */
export const getBrandsBySubCategoryId = (subCategoryId) =>
  Brand.find({
    subCategory: new mongoose.Types.ObjectId(subCategoryId),
  })
    .sort({ order: 1 })
    .lean()
    .then((items) =>
      items.map((item) => ({
        ...withNormalizedGallery(item),
      })),
    );

export const getBrandsBySubCategorySlug = async (slug) => {
  const subcategory = await SubCategory.findOne({ slug }).lean();

  if (!subcategory) {
    return null;
  }

  const brands = await Brand.find({
    subCategory: subcategory._id,
  })
    .sort({ order: 1 })
    .lean();

  return {
    subcategory: subcategory
      ? {
          ...subcategory,
        }
      : subcategory,
    brands: brands.map((item) => ({
      ...withNormalizedGallery(item),
    })),
  };
};

/**
 * Returns legacy product documents for a Semi Finished brand ObjectId.
 */
export const getProductsByBrandId = (brandId) =>
  Product.find({
    brand: new mongoose.Types.ObjectId(brandId),
  })
    .select(legacyProductProjection)
    .sort({ order: 1 })
    .populate("brand")
    .populate("materials")
    .populate("industries")
    .populate("brochureId", "name description isActive")
    .lean()
    .then((products) =>
      products.map((product) =>
        withNormalizedGallery(withBrochureAvailability(product)),
      ),
    );

export const getProductsByBrandSlug = async (slug) => {
  const brand = await Brand.findOne({ slug }).lean();

  if (!brand) {
    return null;
  }

  const products = await Product.find({
    brand: brand._id,
  })
    .select(legacyProductProjection)
    .sort({ order: 1 })
    .populate("brand")
    .populate("materials", "name")
    .populate("industries")
    .populate("brochureId", "name description isActive")
    .lean()
    .then((products) =>
      products.map((product) =>
        withNormalizedGallery(withBrochureAvailability(product)),
      ),
    );

  return {
    brand: {
      ...brand,
    },
    products,
  };
};

/**
 * Returns a legacy Semi Finished product document by slug.
 */
export const getProductBySlug = async (slug) => {
  const product = await Product.findOne({ slug })
    .select(legacyProductProjection)
    .populate("brand")
    .populate("materials")
    .populate("industries")
    .populate("brochureId", "name description isActive")
    .lean();

  if (!product) {
    return null;
  }

  const brand = await Brand.findById(product.brand._id).lean();

  return {
    brand,
    product: withNormalizedGallery(withBrochureAvailability(product)),
  };
};

export default {
  getAllCategories,
  getSemiFinishedCategories,
  getCategoryBySlug,
  getSubCategoriesByCategoryId,
  getSubCategoriesByCategorySlug,
  getBrandsBySubCategoryId,
  getBrandsBySubCategorySlug,
  getProductsByBrandId,
  getProductsByBrandSlug,
  getProductBySlug,
};
