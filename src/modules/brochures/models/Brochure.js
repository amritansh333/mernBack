import mongoose from "mongoose";

const replacementHistorySchema = new mongoose.Schema(
  {
    publicId: { type: String, required: true },
    originalFilename: { type: String, default: "" },
    bytes: { type: Number, min: 0, default: 0 },
    sha256: { type: String, trim: true, lowercase: true, default: "" },
    replacedAt: { type: Date, default: Date.now },
    replacedBy: { type: String, default: "" },
  },
  { _id: false },
);

const brochureSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: { type: String, trim: true, default: "" },
    provider: {
      type: String,
      enum: ["cloudinary"],
      default: "cloudinary",
      required: true,
    },
    publicId: { type: String, required: true, unique: true, trim: true },
    resourceType: {
      type: String,
      enum: ["raw"],
      default: "raw",
      required: true,
    },
    deliveryType: {
      type: String,
      enum: ["authenticated"],
      default: "authenticated",
      required: true,
    },
    originalFilename: { type: String, trim: true, default: "" },
    format: { type: String, trim: true, lowercase: true, default: "pdf" },
    bytes: { type: Number, min: 0, default: 0 },
    uploadedAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    replacementHistory: { type: [replacementHistorySchema], default: [] },
    sha256: { type: String, trim: true, default: "" },
    previewPublicId: { type: String, trim: true, default: "" },
    previewUrl: { type: String, trim: true, default: "" },
  },
  { timestamps: true },
);

brochureSchema.index({ isActive: 1, name: 1 });

export default mongoose.models.Brochure ||
  mongoose.model("Brochure", brochureSchema);
