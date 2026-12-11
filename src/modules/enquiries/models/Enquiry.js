import mongoose from "mongoose";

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

const enquirySchema = new mongoose.Schema(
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
    selectedProducts: {
      type: [String],
      default: [],
      validate: { validator: (value) => value.length <= 100 },
    },
    requirement: { type: String, required: true, trim: true, maxlength: 5000 },
    duplicateFingerprint: {
      type: String,
      trim: true,
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: [
        "New",
        "Contacted",
        "Quotation In Progress",
        "Quotation Sent",
        "Converted",
        "Closed",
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
  },
  { timestamps: true },
);

enquirySchema.index({ createdAt: -1 });
enquirySchema.index({ email: 1, createdAt: -1 });

export default mongoose.models.Enquiry ||
  mongoose.model("Enquiry", enquirySchema);
