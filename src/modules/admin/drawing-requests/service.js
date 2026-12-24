import DrawingRequest from "../../drawingRequests/models/DrawingRequest.js";
import User from "../users/User.js";
import { writeAuditLog } from "../../auditLogService.js";
import {
  createPrivateDownloadUrl,
  deletePrivateDrawing,
} from "../../drawingRequests/services/privateDrawingStorageService.js";

export const ALLOWED_STATUSES = [
  "New",
  "Under Review",
  "Technical Review",
  "Quotation Preparation",
  "Quotation Sent",
  "Completed",
  "Rejected",
];

function normalizeValidationStatus(file) {
  const raw = String(file?.validationStatus || file?.scanStatus || "").trim();
  const normalized = raw.toLowerCase().replace(/[_-]+/g, " ");
  if (normalized === "validated" || normalized === "clean") return "Validated";
  if (normalized === "pending" || normalized === "validation pending")
    return "Pending";
  if (normalized === "rejected") return "Rejected";
  if (normalized === "scanning") return "Scanning";
  if (normalized === "failed" || normalized === "validation failed")
    return "Failed";
  return "Pending";
}

function toAdminDrawingRequest(item) {
  if (!item) return item;
  return {
    ...item,
    files: (item.files || []).map((file) => {
      const mimeType =
        file.detectedMimeType ||
        file.mimeType ||
        (String(file.extension || "").toLowerCase() === "pdf"
          ? "application/pdf"
          : ["png", "jpg", "jpeg"].includes(
                String(file.extension || "").toLowerCase(),
              )
            ? `image/${String(file.extension).toLowerCase() === "jpg" ? "jpeg" : String(file.extension).toLowerCase()}`
            : "application/octet-stream");
      const validationStatus = normalizeValidationStatus(file);
      const canAccess = validationStatus === "Validated";
      return {
        fileId: file.fileId,
        originalFilename:
          file.originalFilename || file.originalName || file.storedFilename,
        storedFilename: file.storedFilename,
        mimeType,
        detectedMimeType: mimeType,
        extension:
          String(file.extension || "")
            .replace(/^\./, "")
            .toLowerCase() ||
          String(file.originalFilename || "")
            .split(".")
            .pop()
            .toLowerCase() ||
          "bin",
        fileSize: file.fileSize ?? file.size ?? 0,
        size: file.fileSize ?? file.size ?? 0,
        validationStatus,
        scanStatus: file.scanStatus,
        storageProvider: file.storageProvider || "cloudinary",
        resourceType: file.resourceType || null,
        uploadedAt: file.uploadedAt || null,
        checksum: file.checksum || null,
        previewAvailable:
          canAccess &&
          ["image/jpeg", "image/png", "application/pdf"].includes(mimeType),
        canDownload: canAccess,
      };
    }),
  };
}

export const listDrawingRequests = async ({
  page = 1,
  limit = 10,
  search = "",
  status = "",
  customer = "",
  company = "",
  assignedTo = "",
  from = "",
  to = "",
  followUpFrom = "",
  followUpTo = "",
  sortBy = "createdAt",
  sortOrder = "desc",
}) => {
  const pageNumber = Math.max(1, Number(page) || 1);
  const limitNumber = Math.max(1, Math.min(Number(limit) || 10, 100));
  const q = String(search || "").trim();
  const normalizedStatus = String(status || "").trim();
  const filter = {};

  if (q) {
    const escapedQuery = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const or = [
      { fullName: { $regex: q, $options: "i" } },
      { email: { $regex: q, $options: "i" } },
      { company: { $regex: q, $options: "i" } },
      { phone: { $regex: q, $options: "i" } },
      {
        $expr: {
          $regexMatch: {
            input: { $toString: "$_id" },
            regex: escapedQuery,
            options: "i",
          },
        },
      },
    ];
    if (/^[a-fA-F0-9]{24}$/.test(q)) {
      or.push({ _id: q });
    }
    filter.$or = or;
  }
  if (customer) filter.fullName = { $regex: customer, $options: "i" };
  if (company) filter.company = { $regex: company, $options: "i" };
  if (normalizedStatus && ALLOWED_STATUSES.includes(normalizedStatus))
    filter.status = normalizedStatus;
  if (assignedTo) filter.assignedTo = assignedTo;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = new Date(from);
    if (to) filter.createdAt.$lte = new Date(to);
  }
  if (followUpFrom || followUpTo) {
    filter.followUpDate = {};
    if (followUpFrom) filter.followUpDate.$gte = new Date(followUpFrom);
    if (followUpTo) filter.followUpDate.$lte = new Date(followUpTo);
  }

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
  const skip = (pageNumber - 1) * limitNumber;
  const [rows, total] = await Promise.all([
    DrawingRequest.find(filter)
      .populate("assignedTo", "name email role")
      .select("-files.storageKey -internalNotes")
      .sort({ [sortField]: sortOrder === "asc" ? 1 : -1 })
      .skip(skip)
      .limit(limitNumber)
      .lean(),
    DrawingRequest.countDocuments(filter),
  ]);
  return {
    rows: rows.map(toAdminDrawingRequest),
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      pages: Math.max(1, Math.ceil(total / limitNumber)),
    },
  };
};

export const getDrawingRequest = async (id) => {
  const item = await DrawingRequest.findById(id)
    .populate("assignedTo", "name email role")
    .populate("statusHistory.changedBy", "name email")
    .populate("internalNotes.createdBy", "name email")
    .populate("downloadHistory.adminId", "name email")
    .select("-files.storageKey")
    .lean();
  return item ? toAdminDrawingRequest(item) : null;
};

export const getDrawingRequestStats = async () => {
  const now = new Date();
  const [statusCounts, totals] = await Promise.all([
    DrawingRequest.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    DrawingRequest.aggregate([
      {
        $facet: {
          total: [{ $count: "count" }],
          awaitingReview: [
            { $match: { status: "New" } },
            { $count: "count" },
          ],
          inProgress: [
            {
              $match: {
                status: {
                  $in: [
                    "Under Review",
                    "Technical Review",
                    "Quotation Preparation",
                    "Quotation Sent",
                  ],
                },
              },
            },
            { $count: "count" },
          ],
          awaitingFollowUp: [
            {
              $match: {
                followUpDate: { $ne: null },
                status: { $nin: ["Completed", "Closed", "Rejected"] },
              },
            },
            { $count: "count" },
          ],
          overdueFollowUp: [
            {
              $match: {
                followUpDate: { $lt: now },
                status: { $nin: ["Completed", "Closed", "Rejected"] },
              },
            },
            { $count: "count" },
          ],
          completed: [
            { $match: { status: "Completed" } },
            { $count: "count" },
          ],
          closed: [
            { $match: { status: "Closed" } },
            { $count: "count" },
          ],
        },
      },
    ]),
  ]);

  const countByStatus = Object.fromEntries(
    statusCounts.map((entry) => [entry._id || "Unknown", entry.count]),
  );
  const facet = totals[0] || {};
  const facetCount = (name) => facet[name]?.[0]?.count || 0;
  return {
    total: facetCount("total"),
    newRequests: countByStatus.New || 0,
    inProgress: facetCount("inProgress"),
    completed: facetCount("completed"),
    closed: facetCount("closed"),
    awaitingReview: facetCount("awaitingReview"),
    awaitingFollowUp: facetCount("awaitingFollowUp"),
    overdueFollowUp: facetCount("overdueFollowUp"),
  };
};

export const updateDrawingRequestStatus = async (
  id,
  status,
  adminId,
  remarks = "",
) => {
  if (!ALLOWED_STATUSES.includes(status)) {
    const error = new Error("Invalid status value");
    error.statusCode = 422;
    throw error;
  }
  const item = await DrawingRequest.findById(id);
  if (!item) return null;
  const previousStatus = item.status;
  item.status = status;
  item.statusHistory.push({
    previousStatus,
    newStatus: status,
    changedBy: adminId,
    remarks,
  });
  await item.save();
  await writeAuditLog({
    adminId,
    action: "drawing_request.status_changed",
    entityType: "DrawingRequest",
    entityId: item._id,
    metadata: { previousStatus, newStatus: status },
  });
  return item.toObject();
};

export const assignDrawingRequest = async (id, assignedTo, adminId) => {
  const item = await DrawingRequest.findById(id);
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
    action: "drawing_request.assigned",
    entityType: "DrawingRequest",
    entityId: item._id,
    metadata: { assignedTo: assignedTo || null },
  });
  return item.toObject();
};

export const addDrawingRequestNote = async (id, content, adminId) => {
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
  const item = await DrawingRequest.findById(id);
  if (!item) return null;
  item.internalNotes.push({
    content: content.trim(),
    createdBy: adminId,
    createdAt: new Date(),
  });
  await item.save();
  await writeAuditLog({
    adminId,
    action: "drawing_request.note_added",
    entityType: "DrawingRequest",
    entityId: item._id,
    metadata: {},
  });
  return item.toObject();
};

export const updateDrawingRequestFollowUp = async (
  id,
  followUpDate,
  adminId,
) => {
  const parsed = followUpDate ? new Date(followUpDate) : null;
  if (parsed && Number.isNaN(parsed.getTime())) {
    const error = new Error("Invalid follow-up date");
    error.statusCode = 422;
    throw error;
  }
  const item = await DrawingRequest.findById(id);
  if (!item) return null;
  item.followUpDate = parsed;
  await item.save();
  await writeAuditLog({
    adminId,
    action: "drawing_request.follow_up_updated",
    entityType: "DrawingRequest",
    entityId: item._id,
    metadata: { followUpDate: parsed },
  });
  return item.toObject();
};

export const previewDrawingFile = async ({ requestId, fileId }) => {
  const item = await DrawingRequest.findById(requestId).lean();
  if (!item) {
    const error = new Error("Drawing request not found");
    error.statusCode = 404;
    throw error;
  }
  const file = (item.files || []).find(
    (candidate) => candidate.fileId === fileId,
  );
  if (!file) {
    const error = new Error("Drawing file not found");
    error.statusCode = 404;
    throw error;
  }
  if (normalizeValidationStatus(file) !== "Validated") {
    const error = new Error("Drawing file is not available for preview");
    error.statusCode = 409;
    throw error;
  }
  const mimeType = file.detectedMimeType || "application/octet-stream";
  if (!["image/jpeg", "image/png", "application/pdf"].includes(mimeType)) {
    const error = new Error("Preview is not available for this file type");
    error.statusCode = 415;
    throw error;
  }
  const url = createPrivateDownloadUrl(
    file.storageKey,
    file.originalFilename,
    mimeType,
    file.resourceType,
  );
  const response = await fetch(url);
  if (!response.ok) {
    const error = new Error("Stored drawing file is unavailable");
    error.statusCode = 404;
    throw error;
  }
  return {
    response,
    filename: sanitizeDownloadFilename(file.originalFilename),
    contentType: mimeType,
  };
};

export const downloadDrawingFile = async ({
  requestId,
  fileId,
  adminId,
  ip,
  userAgent,
}) => {
  const item = await DrawingRequest.findById(requestId).lean();
  if (!item) {
    const error = new Error("Drawing request not found");
    error.statusCode = 404;
    throw error;
  }
  const file = (item.files || []).find(
    (candidate) => candidate.fileId === fileId,
  );
  if (!file) {
    const error = new Error("Drawing file not found");
    error.statusCode = 404;
    throw error;
  }
  if (normalizeValidationStatus(file) !== "Validated") {
    const error = new Error("Drawing file is not available for download");
    error.statusCode = 409;
    throw error;
  }

  const url = createPrivateDownloadUrl(
    file.storageKey,
    file.originalFilename,
    file.detectedMimeType,
    file.resourceType,
  );
  const response = await fetch(url);
  if (!response.ok) {
    const error = new Error("Stored drawing file is unavailable");
    error.statusCode = 404;
    throw error;
  }

  await DrawingRequest.updateOne(
    { _id: requestId },
    {
      $push: {
        downloadHistory: {
          adminId,
          fileId,
          downloadedAt: new Date(),
          ip,
          userAgent,
        },
      },
    },
  );
  await writeAuditLog({
    adminId,
    action: "drawing_request.file_downloaded",
    entityType: "DrawingRequest",
    entityId: item._id,
    metadata: { fileId, storageProvider: file.storageProvider },
  });

  return {
    response,
    filename: file.originalFilename
      .replace(/[\r\n"]/g, "")
      .replace(/[^\w.\- ()]/g, "_")
      .slice(0, 255),
    contentType: file.detectedMimeType || "application/octet-stream",
  };
};

export const deleteDrawingRequest = async (id) => {
  const item = await DrawingRequest.findById(id).lean();
  if (!item) return null;
  await Promise.allSettled(
    (item.files || []).map((file) =>
      deletePrivateDrawing(file.storageKey, file.resourceType || "raw"),
    ),
  );
  await DrawingRequest.deleteOne({ _id: id });
  return item;
};

function sanitizeDownloadFilename(value) {
  return String(value || "drawing")
    .replace(/[\r\n"]/g, "")
    .replace(/[^\w.\- ()]/g, "_")
    .slice(0, 255);
}

export default {
  listDrawingRequests,
  getDrawingRequestStats,
  getDrawingRequest,
  updateDrawingRequestStatus,
  assignDrawingRequest,
  addDrawingRequestNote,
  updateDrawingRequestFollowUp,
  previewDrawingFile,
  downloadDrawingFile,
  deleteDrawingRequest,
};
