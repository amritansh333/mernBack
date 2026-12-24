import Enquiry from "../../enquiries/models/Enquiry.js";
import User from "../users/User.js";
import { writeAuditLog } from "../../auditLogService.js";

export const ALLOWED_STATUSES = [
  "New",
  "Contacted",
  "Quotation In Progress",
  "Quotation Sent",
  "Converted",
  "Closed",
  "Rejected",
];

export const listEnquiries = async ({
  page = 1,
  limit = 10,
  search = "",
  status = "",
  customer = "",
  company = "",
  assignedTo = "",
  from = "",
  to = "",
  sortBy = "createdAt",
  sortOrder = "desc",
}) => {
  const q = (search || "").trim();
  const normalizedStatus = typeof status === "string" ? status.trim() : "";
  const filter = {};

  if (q) {
    filter.$or = [
      { fullName: { $regex: q, $options: "i" } },
      { email: { $regex: q, $options: "i" } },
      { company: { $regex: q, $options: "i" } },
      { selectedProducts: { $regex: q, $options: "i" } },
      { phone: { $regex: q, $options: "i" } },
      { requirement: { $regex: q, $options: "i" } },
    ];
  }

  if (normalizedStatus && ALLOWED_STATUSES.includes(normalizedStatus)) {
    filter.status = normalizedStatus;
  }
  if (customer)
    filter.$or = [
      ...(filter.$or || []),
      { fullName: { $regex: customer, $options: "i" } },
    ];
  if (company) filter.company = { $regex: company, $options: "i" };
  if (assignedTo === "unassigned") {
    filter.assignedTo = null;
  } else if (assignedTo) {
    filter.assignedTo = assignedTo;
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }

  const skip = Math.max(0, page - 1) * limit;
  const sortField = [
    "createdAt",
    "updatedAt",
    "fullName",
    "company",
    "email",
    "status",
  ].includes(sortBy)
    ? sortBy
    : "createdAt";
  const [rowsRaw, total] = await Promise.all([
    Enquiry.find(filter)
      .populate("assignedTo", "name email role")
      .sort({ [sortField]: sortOrder === "asc" ? 1 : -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Enquiry.countDocuments(filter),
  ]);

  const rows = rowsRaw.map((r) => ({
    ...r,
    name: r.fullName,
    status: r.status || "New",
  }));

  return {
    rows,
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

export const getEnquiry = async (id) => {
  const item = await Enquiry.findById(id)
    .populate("assignedTo", "name email role")
    .populate("internalNotes.createdBy", "name email role")
    .populate("statusHistory.changedBy", "name email role")
    .lean();
  return item
    ? { ...item, name: item.fullName, status: item.status || "New" }
    : null;
};

export const updateEnquiryStatus = async (
  id,
  status,
  adminId,
  remarks = "",
) => {
  const normalizedStatus = typeof status === "string" ? status.trim() : "";

  if (!ALLOWED_STATUSES.includes(normalizedStatus)) {
    const error = new Error("Invalid status value");
    error.statusCode = 422;
    throw error;
  }

  const item = await Enquiry.findById(id);
  if (!item) return null;
  const previousStatus = item.status;
  item.status = normalizedStatus;
  item.statusHistory.push({
    previousStatus,
    newStatus: normalizedStatus,
    changedBy: adminId,
    remarks,
  });
  await item.save();
  await writeAuditLog({
    adminId,
    action: "enquiry.status_changed",
    entityType: "Enquiry",
    entityId: item._id,
    metadata: { previousStatus, newStatus: normalizedStatus },
  });
  return item.toObject();
};

export const assignEnquiry = async (id, assignedTo, adminId) => {
  const item = await Enquiry.findById(id);
  if (!item) return null;
  if (assignedTo) {
    const user = await User.findOne({
      _id: assignedTo,
      status: "Active",
    }).lean();
    if (!user) {
      const error = new Error("Assigned employee is invalid or inactive");
      error.statusCode = 422;
      throw error;
    }
  }
  item.assignedTo = assignedTo || null;
  await item.save();
  await writeAuditLog({
    adminId,
    action: "enquiry.assigned",
    entityType: "Enquiry",
    entityId: item._id,
    metadata: { assignedTo: assignedTo || null },
  });
  return item.toObject();
};

export const addEnquiryNote = async (id, content, adminId) => {
  if (
    typeof content !== "string" ||
    content.trim().length < 1 ||
    content.trim().length > 3000
  ) {
    const error = new Error(
      "Internal note must be between 1 and 3000 characters",
    );
    error.statusCode = 422;
    throw error;
  }
  const item = await Enquiry.findById(id);
  if (!item) return null;
  item.internalNotes.push({
    content: content.trim(),
    createdBy: adminId,
    createdAt: new Date(),
  });
  await item.save();
  await writeAuditLog({
    adminId,
    action: "enquiry.note_added",
    entityType: "Enquiry",
    entityId: item._id,
    metadata: {},
  });
  return item.toObject();
};

export const updateEnquiryFollowUp = async (id, followUpDate, adminId) => {
  const parsed = followUpDate ? new Date(followUpDate) : null;
  if (parsed && Number.isNaN(parsed.getTime())) {
    const error = new Error("Invalid follow-up date");
    error.statusCode = 422;
    throw error;
  }
  const item = await Enquiry.findById(id);
  if (!item) return null;
  item.followUpDate = parsed;
  await item.save();
  await writeAuditLog({
    adminId,
    action: "enquiry.follow_up_updated",
    entityType: "Enquiry",
    entityId: item._id,
    metadata: { followUpDate: parsed },
  });
  return item.toObject();
};

export default {
  listEnquiries,
  getEnquiry,
  updateEnquiryStatus,
  assignEnquiry,
  addEnquiryNote,
  updateEnquiryFollowUp,
};
