import Brochure from "../models/Brochure.js";
import Product from "../../../models/Product.js";

export const count = (query) => Brochure.countDocuments(query);
export const find = (query, options) =>
  Brochure.find(query)
    .sort(options.sort)
    .skip(options.skip)
    .limit(options.limit)
    .lean();
export const findById = (id) => Brochure.findById(id).lean();
export const findBySlug = (slug) => Brochure.findOne({ slug }).lean();
export const findByPublicId = (publicId) =>
  Brochure.findOne({ publicId }).lean();
export const create = (payload) => Brochure.create(payload);
export const updateById = (id, payload) =>
  Brochure.findByIdAndUpdate(id, payload, {
    new: true,
    runValidators: true,
  }).lean();
export const deleteById = (id) => Brochure.findByIdAndDelete(id).lean();
export const countProducts = (brochureId) =>
  Product.countDocuments({ brochureId });
export const findProducts = (brochureId) =>
  Product.find({ brochureId })
    .select("_id name slug isVisible")
    .sort({ name: 1 })
    .lean();
