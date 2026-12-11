import mongoose from "mongoose";

export const isObjectId = (value) =>
  typeof value === "string" && mongoose.Types.ObjectId.isValid(value);

export const validatePagination = (query) => ({
  page: Math.max(1, Number(query.page) || 1),
  limit: Math.max(1, Math.min(200, Number(query.limit) || 50)),
});
