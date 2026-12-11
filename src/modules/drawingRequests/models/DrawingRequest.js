import mongoose from "mongoose";

const fileSchema = new mongoose.Schema(
  {
    fileId: { type: String, required: true },
    originalFilename: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    storedFilename: { type: String, required: true, trim: true },
    storageProvider: { type: String, required: true, enum: ["cloudinary"] },
    storageKey: { type: String, required: true, trim: true },
    resourceType: { type: String, enum: ["raw", "image"], default: null },
    detectedMimeType: { type: String, required: true, trim: true },
    extension: { type: String, required: true, trim: true },
    fileSize: { type: Number, required: true, min: 1 },
    checksum: { type: String, required: true },
    validationStatus: {
      type: String,
      enum: [
        "Validated",
        "Pending",
        "Rejected",
        "Scanning",
        "Failed",
        "Validation pending",
        "Validation Pending",
        "Validation failed",
        "Clean",
      ],
      default: "Validated",
      required: true,
    },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const statusHistorySchema = new mongoose.Schema(
  {
    previousStatus: { type: String, default: null },
    newStatus: { type: String, required: true },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    changedAt: { type: Date, default: Date.now },
    remarks: { type: String, trim: true, maxlength: 1000, default: "" },
  },
  { _id: false },
);

const internalNoteSchema = new mongoose.Schema(
  {
    content: { type: String, required: true, trim: true, maxlength: 3000 },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const downloadHistorySchema = new mongoose.Schema(
  {
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    fileId: { type: String, required: true },
    downloadedAt: { type: Date, default: Date.now },
    ip: { type: String, trim: true, default: "" },
    userAgent: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { _id: false },
);

const drawingRequestSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    company: { type: String, required: true, trim: true, maxlength: 150 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    notes: { type: String, trim: true, maxlength: 5000, default: "" },
    duplicateFingerprint: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null,
      unique: true,
      sparse: true,
      index: true,
    },
    files: { type: [fileSchema], required: true, default: [] },
    status: {
      type: String,
      enum: [
        "New",
        "Under Review",
        "Technical Review",
        "Quotation Preparation",
        "Quotation Sent",
        "Completed",
        "Rejected",
      ],
      default: "New",
      index: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    internalNotes: { type: [internalNoteSchema], default: [] },
    followUpDate: { type: Date, default: null, index: true },
    statusHistory: { type: [statusHistorySchema], default: [] },
    downloadHistory: { type: [downloadHistorySchema], default: [] },
  },
  { timestamps: true },
);

drawingRequestSchema.index({ createdAt: -1 });
drawingRequestSchema.index({ email: 1, createdAt: -1 });

export default mongoose.models.DrawingRequest ||
  mongoose.model("DrawingRequest", drawingRequestSchema);
