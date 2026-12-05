import mongoose from "mongoose";

const { Schema } = mongoose;

const mediaSchema = new Schema(
  {
    type: { type: String, enum: ["image", "video"], required: true },
    originalFilename: { type: String, default: "", trim: true },
    url: { type: String, required: true, trim: true },
    title: { type: String, default: "", trim: true, maxlength: 300 },
    caption: { type: String, default: "", trim: true, maxlength: 1000 },
    altText: { type: String, default: "", trim: true, maxlength: 500 },
    description: { type: String, default: "", trim: true, maxlength: 2000 },
    associatedName: { type: String, default: "", trim: true, maxlength: 300 },
    poster: { type: String, default: "", trim: true },
    displayOrder: { type: Number, default: 0 },
    featured: { type: Boolean, default: false },
    category: { type: String, default: "", trim: true },
    tags: { type: [String], default: [] },
    width: { type: Number, min: 0 },
    height: { type: Number, min: 0 },
    duration: { type: Number, min: 0 },
    fileSize: { type: Number, min: 0 },
    mimeType: { type: String, default: "", trim: true },
    aspectRatio: { type: String, default: "", trim: true },
    focalPoint: { type: String, default: "50% 50%", trim: true },
    seoDescription: { type: String, default: "", trim: true, maxlength: 500 },
  },
  { _id: true },
);

const additionalInfoSchema = new Schema(
  {
    manufacturingProcess: { type: String, default: "", trim: true },
    machineName: { type: String, default: "", trim: true },
    facilityName: { type: String, default: "", trim: true },
    materialsHandled: { type: [String], default: [] },
    productionCapability: { type: String, default: "", trim: true },
    technicalDetails: { type: String, default: "" },
    specifications: { type: String, default: "" },
    applications: { type: [String], default: [] },
    relatedCapabilities: {
      type: [Schema.Types.ObjectId],
      ref: "ManufacturingCapability",
      default: [],
    },
    faqs: {
      type: [
        new Schema(
          {
            question: { type: String, trim: true },
            answer: { type: String, trim: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  { _id: false },
);

const seoSchema = new Schema(
  {
    title: { type: String, default: "", trim: true, maxlength: 160 },
    description: { type: String, default: "", trim: true, maxlength: 320 },
    keywords: { type: [String], default: [] },
    canonicalUrl: { type: String, default: "", trim: true },
    ogTitle: { type: String, default: "", trim: true, maxlength: 160 },
    ogDescription: { type: String, default: "", trim: true, maxlength: 320 },
    ogImage: { type: String, default: "", trim: true },
  },
  { _id: false },
);

const manufacturingCapabilitySchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 300 },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      index: true,
    },
    shortDescription: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
    detailedDescription: { type: String, default: "", trim: true },
    category: { type: String, default: "", trim: true, index: true },
    displayOrder: { type: Number, default: 0, index: true },
    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft",
      index: true,
    },
    featured: { type: Boolean, default: false, index: true },
    publishedAt: { type: Date, index: true },
    media: { type: [mediaSchema], default: [] },
    seo: { type: seoSchema, default: {} },
    additionalInfo: { type: additionalInfoSchema, default: {} },
    tags: { type: [String], default: [], index: true },
  },
  { timestamps: true },
);

manufacturingCapabilitySchema.index({
  status: 1,
  displayOrder: 1,
  publishedAt: -1,
});
manufacturingCapabilitySchema.index({
  title: "text",
  shortDescription: "text",
  detailedDescription: "text",
});

export default mongoose.model(
  "ManufacturingCapability",
  manufacturingCapabilitySchema,
);
