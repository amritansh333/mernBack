import mongoose from "mongoose";

export const entityImageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    pubId: { type: String, default: null, trim: true },
    filename: { type: String, default: "", trim: true },
    url: { type: String, required: true, trim: true },
    alt: { type: String, default: "", trim: true },
    format: {
      type: String,
      enum: ["webp", "jpeg", "jpg", "png"],
      default: "jpeg",
    },
    mimeType: { type: String, default: "", trim: true },
    size: { type: Number, default: 0, min: 0 },
    width: { type: Number, default: 0, min: 0 },
    height: { type: Number, default: 0, min: 0 },
    order: { type: Number, required: true, min: 0 },
    sortOrder: { type: Number, default: 0, min: 0 },
    isPrimary: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);
