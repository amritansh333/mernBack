import mongoose from "mongoose";

const downloadHistorySchema = new mongoose.Schema(
  {
    brochureId: { type: String, default: "", trim: true },
    brochureSlug: { type: String, default: "", trim: true, lowercase: true },
    brochureName: { type: String, default: "", trim: true },
    eventId: {
      type: String,
      default: "",
      trim: true,
    },

    productId: {
      type: String,
      default: "",
      trim: true,
    },

    productSlug: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
    },

    productName: {
      type: String,
      default: "",
      trim: true,
    },

    downloadedAt: {
      type: Date,
      required: true,
    },

    sessionId: {
      type: String,
      required: true,
      trim: true,
    },

    status: {
      type: String,
      enum: ["initiated", "completed", "failed"],
      default: "completed",
      trim: true,
    },

    ip: {
      type: String,
      default: "",
      trim: true,
    },

    userAgent: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { _id: false },
);

const viewHistorySchema = new mongoose.Schema(
  {
    brochureId: { type: String, default: "", trim: true },
    brochureSlug: { type: String, default: "", trim: true, lowercase: true },
    eventId: {
      type: String,
      default: "",
      trim: true,
    },

    productId: {
      type: String,
      default: "",
      trim: true,
    },

    productSlug: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
    },

    productName: {
      type: String,
      default: "",
      trim: true,
    },

    brochureName: {
      type: String,
      default: "",
      trim: true,
    },

    viewedAt: {
      type: Date,
      required: true,
    },

    sessionId: {
      type: String,
      required: true,
      trim: true,
    },

    ip: {
      type: String,
      default: "",
      trim: true,
    },

    userAgent: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { _id: false },
);

const leadSchema = new mongoose.Schema(
  {
    submissionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },

    firstName: {
      type: String,
      required: true,
      trim: true,
    },

    lastName: {
      type: String,
      required: true,
      trim: true,
    },

    companyName: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        "Please enter a valid email address",
      ],
    },

    mobileNumber: {
      type: String,
      required: true,
      trim: true,
    },

    productId: {
      type: String,
      default: "",
      trim: true,
    },

    productSlug: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
    },

    productName: {
      type: String,
      default: "",
      trim: true,
    },

    sourceType: {
      type: String,
      enum: ["product", "resources"],
      default: "product",
      trim: true,
    },

    sourcePage: {
      type: String,
      default: "",
      trim: true,
    },

    brochureId: {
      type: String,
      default: "",
      trim: true,
    },

    brochureSlug: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
    },

    brochureName: {
      type: String,
      default: "",
      trim: true,
    },

    currentRoute: {
      type: String,
      required: true,
      trim: true,
    },

    status: {
      type: String,
      required: true,
      trim: true,
      default: "otp_requested",
    },

    downloadCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    verifiedAt: {
      type: Date,
      default: null,
    },

    lastDownloadedAt: {
      type: Date,
      default: null,
    },

    downloadHistory: {
      type: [downloadHistorySchema],
      default: [],
    },

    viewCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    lastViewedAt: {
      type: Date,
      default: null,
    },

    viewHistory: {
      type: [viewHistorySchema],
      default: [],
    },
  },
  { timestamps: true },
);

leadSchema.index({ email: 1, mobileNumber: 1, productId: 1 });
leadSchema.index({ email: 1, mobileNumber: 1 });
leadSchema.index({ productSlug: 1, createdAt: -1 });
leadSchema.index({ "downloadHistory.eventId": 1 });
leadSchema.index({ "viewHistory.eventId": 1 });

export default mongoose.model("Lead", leadSchema);
