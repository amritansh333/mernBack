import Product from "../../../models/Product.js";
import Category from "../../../models/Category.js";
import Brand from "../../../models/Brand.js";
import Material from "../../../models/Material.js";
import Enquiry from "../../enquiries/models/Enquiry.js";
import SubCategory from "../../../models/SubCategory.js";
import Industry from "../../../models/Industry.js";
import BlogPost from "../../../models/BlogPost.js";
import User from "../users/User.js";
import mongoose from "mongoose";
import BrochureLead from "../../brochure/models/Lead.js";
import NewsEvent from "../../../models/NewsEvent.js";
import AuditLog from "../../../models/AuditLog.js";
import DrawingRequest from "../../drawingRequests/models/DrawingRequest.js";

export const countProducts = () => Product.countDocuments({});
export const countCategories = () => Category.countDocuments({});
export const countBrands = () => Brand.countDocuments({});
export const countMaterials = () => Material.countDocuments({});
export const countSubcategories = () =>
  SubCategory ? SubCategory.countDocuments({}) : Promise.resolve(0);

export const countBrochureDownloads = async () => {
  const Model = mongoose.models.Lead || BrochureLead;
  const rows = await Model.aggregate([
    {
      $unwind: { path: "$downloadHistory", preserveNullAndEmptyArrays: false },
    },
    {
      $match: {
        $or: [
          { "downloadHistory.status": "completed" },
          { "downloadHistory.status": { $exists: false } },
          { "downloadHistory.status": "" },
          { "downloadHistory.status": null },
          { "downloadHistory.status": null },
        ],
      },
    },
    { $match: { "downloadHistory.eventId": { $type: "string", $ne: "" } } },
    { $group: { _id: "$downloadHistory.eventId" } },
    { $count: "total" },
  ]);
  return rows[0]?.total || 0;
};

export const countBrochureViews = async () => {
  const Model = mongoose.models.Lead || BrochureLead;
  const rows = await Model.aggregate([
    { $unwind: { path: "$viewHistory", preserveNullAndEmptyArrays: false } },
    { $match: { "viewHistory.eventId": { $type: "string", $ne: "" } } },
    { $group: { _id: "$viewHistory.eventId" } },
    { $count: "total" },
  ]);
  return rows[0]?.total || 0;
};

export const countUniqueBrochureProducts = async () => {
  const Model = mongoose.models.Lead || BrochureLead;
  const [views, downloadRows] = await Promise.all([
    Model.aggregate([
      { $unwind: "$viewHistory" },
      {
        $match: {
          "viewHistory.eventId": { $type: "string", $ne: "" },
          "viewHistory.productSlug": { $type: "string", $ne: "" },
        },
      },
      {
        $group: {
          _id: "$viewHistory.eventId",
          productSlug: { $first: "$viewHistory.productSlug" },
        },
      },
      { $group: { _id: "$productSlug" } },
      { $count: "total" },
    ]),
    Model.aggregate([
      { $unwind: "$downloadHistory" },
      {
        $match: {
          $or: [
            { "downloadHistory.status": "completed" },
            { "downloadHistory.status": { $exists: false } },
            { "downloadHistory.status": "" },
            { "downloadHistory.status": null },
            { "downloadHistory.status": null },
          ],
        },
      },
      {
        $match: {
          "downloadHistory.eventId": { $type: "string", $ne: "" },
          "downloadHistory.productSlug": { $type: "string", $ne: "" },
        },
      },
      {
        $group: {
          _id: "$downloadHistory.eventId",
          productSlug: { $first: "$downloadHistory.productSlug" },
        },
      },
      { $group: { _id: "$productSlug" } },
      { $count: "total" },
    ]),
  ]);
  return {
    viewed: views[0]?.total || 0,
    downloaded: downloadRows[0]?.total || 0,
  };
};

// Additional optional counts: drawing requests, quote requests, users, roles
export const countDrawingRequests = () => {
  const Model = mongoose.models.DrawingRequest;
  return Model ? Model.countDocuments({}) : Promise.resolve(0);
};

export const countEnquiries = () => {
  // Count enquiries (single source-of-truth collection).
  return Enquiry ? Enquiry.countDocuments({}) : Promise.resolve(0);
};

export const countIndustries = () => Industry.countDocuments({});

export const countBlog = () => BlogPost.countDocuments({});
export const countPublishedBlog = () =>
  BlogPost.countDocuments({ publishedAt: { $type: "date", $lte: new Date() } });
export const countProductViews = async () =>
  countBrochureViews();

export const getPeriodRange = (period = "30d", from = "", to = "") => {
  const now = new Date();
  if (period === "custom" && (from || to)) {
    let start = null;
    let end = now;
    if (from) {
      const parsedStart = new Date(from);
      if (!Number.isNaN(parsedStart.getTime())) start = parsedStart;
    }
    if (to) {
      const parsedEnd = new Date(`${to}T23:59:59.999Z`);
      if (!Number.isNaN(parsedEnd.getTime())) end = parsedEnd;
    }
    if (start) return { start, end };
  }
  if (period === "today") {
    const start = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      0,
      0,
      0,
      0,
    ));
    return { start, end: now };
  }
  if (period === "7d") {
    const start = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - 6,
      0,
      0,
      0,
      0,
    ));
    return { start, end: now };
  }
  if (period === "30d") {
    const start = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - 29,
      0,
      0,
      0,
      0,
    ));
    return { start, end: now };
  }
  return null;
};

export const countCreatedInPeriod = (Model, period = "30d") => {
  const range = getPeriodRange(period);
  if (!range) return Model.countDocuments({});
  return Model.countDocuments({ createdAt: { $gte: range.start, $lte: range.end } });
};

export const countUsers = () => User.countDocuments({});

export const countRoles = () => {
  const Model = mongoose.models.Role;
  return Model ? Model.countDocuments({}) : Promise.resolve(0);
};

export const countContent = () => {
  const Model = mongoose.models.ContentEntry;
  return Model ? Model.countDocuments({}) : Promise.resolve(0);
};

export const countEvents = () => NewsEvent.countDocuments({ type: "Event" });
export const countPublishedEvents = () =>
  NewsEvent.countDocuments({ type: "Event", status: "published" });
export const countDraftEvents = () =>
  NewsEvent.countDocuments({ type: "Event", status: "draft" });
export const countUpcomingEvents = () =>
  NewsEvent.countDocuments({
    type: "Event",
    status: "published",
    "event.startDate": { $gte: new Date() },
  });

export const latestProducts = (limit = 10) =>
  Product.find({})
    .populate("category", "name slug")
    .populate("subCategory", "name slug")
    .populate("brand", "name slug")
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
export const latestEnquiries = (limit = 6) =>
  Enquiry.find({})
    .populate("assignedTo", "name email role")
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
export const latestDrawingRequests = (limit = 6) =>
  DrawingRequest.find({})
    .populate("assignedTo", "name email role")
    .select("-files.storageKey -internalNotes -statusHistory")
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
export const latestLeads = (limit = 10) => {
  const Model = mongoose.models.Lead || BrochureLead;

  return Model
    ? Model.find({}).sort({ createdAt: -1 }).limit(limit).lean()
    : Promise.resolve([]);
};
export const latestDownloads = (limit = 10) => {
  const Model = mongoose.models.Lead || BrochureLead;
  if (!Model) return Promise.resolve([]);
  return Model.aggregate([
    { $unwind: "$downloadHistory" },
    {
      $match: {
        $or: [
          { "downloadHistory.status": "completed" },
          { "downloadHistory.status": { $exists: false } },
          { "downloadHistory.status": "" },
          { "downloadHistory.status": null },
        ],
      },
    },
    { $match: { "downloadHistory.eventId": { $type: "string", $ne: "" } } },
    {
      $group: {
        _id: "$downloadHistory.eventId",
        leadId: { $first: "$_id" },
        firstName: { $first: "$firstName" },
        lastName: { $first: "$lastName" },
        email: { $first: "$email" },
        companyName: { $first: "$companyName" },
        mobileNumber: { $first: "$mobileNumber" },
        event: { $first: "$downloadHistory" },
      },
    },
    { $set: { downloadedAt: "$event.downloadedAt" } },
    { $sort: { downloadedAt: -1 } },
    { $limit: Math.max(1, Math.min(Number(limit) || 10, 100)) },
    {
      $project: {
        _id: 0,
        eventId: "$_id",
        leadId: "$leadId",
        customerName: {
          $trim: {
            input: {
              $concat: [
                { $ifNull: ["$firstName", ""] },
                " ",
                { $ifNull: ["$lastName", ""] },
              ],
            },
          },
        },
        email: "$email",
        companyName: "$companyName",
        mobileNumber: "$mobileNumber",
        productId: "$event.productId",
        productSlug: "$event.productSlug",
        productName: "$event.productName",
        downloadedAt: "$downloadedAt",
        sessionId: "$event.sessionId",
        status: { $ifNull: ["$event.status", "completed"] },
        name: "$event.productName",
        leadName: {
          $trim: {
            input: {
              $concat: [
                { $ifNull: ["$firstName", ""] },
                " ",
                { $ifNull: ["$lastName", ""] },
              ],
            },
          },
        },
      },
    },
  ]);
};

export const latestViews = (limit = 10) => {
  const Model = mongoose.models.Lead || BrochureLead;
  if (!Model) return Promise.resolve([]);
  return Model.aggregate([
    { $unwind: "$viewHistory" },
    { $match: { "viewHistory.eventId": { $type: "string", $ne: "" } } },
    {
      $group: {
        _id: "$viewHistory.eventId",
        leadId: { $first: "$_id" },
        firstName: { $first: "$firstName" },
        lastName: { $first: "$lastName" },
        event: { $first: "$viewHistory" },
      },
    },
    { $set: { viewedAt: "$event.viewedAt" } },
    { $sort: { viewedAt: -1 } },
    { $limit: Math.max(1, Math.min(Number(limit) || 10, 100)) },
    {
      $project: {
        _id: 0,
        eventId: "$_id",
        productId: "$event.productId",
        productSlug: "$event.productSlug",
        productName: "$event.productName",
        viewedAt: "$viewedAt",
        sessionId: "$event.sessionId",
        leadId: "$leadId",
        name: "$event.productName",
        leadName: {
          $concat: [
            { $ifNull: ["$firstName", ""] },
            " ",
            { $ifNull: ["$lastName", ""] },
          ],
        },
      },
    },
  ]);
};

export const countVerifiedLeads = () =>
  (mongoose.models.Lead || BrochureLead).countDocuments({
    $or: [
      { status: { $in: ["otp_verified", "verified", "download_authorized"] } },
      { verifiedAt: { $ne: null } },
    ],
  });

export const brochureProductActivity = async () => {
  const Model = mongoose.models.Lead || BrochureLead;
  const rows = await Model.aggregate([
    {
      $facet: {
        views: [
          {
            $unwind: {
              path: "$viewHistory",
              preserveNullAndEmptyArrays: false,
            },
          },
          {
            $match: {
              "viewHistory.eventId": { $type: "string", $ne: "" },
              "viewHistory.productSlug": { $type: "string", $ne: "" },
            },
          },
          {
            $group: {
              _id: "$viewHistory.eventId",
              leadId: { $first: "$_id" },
              productSlug: { $first: "$viewHistory.productSlug" },
              productName: { $first: "$viewHistory.productName" },
            },
          },
          {
            $group: {
              _id: "$productSlug",
              productName: { $first: "$productName" },
              views: { $sum: 1 },
              uniqueCustomers: { $addToSet: "$leadId" },
            },
          },
          { $set: { uniqueCustomers: { $size: "$uniqueCustomers" } } },
        ],
        downloads: [
          {
            $unwind: {
              path: "$downloadHistory",
              preserveNullAndEmptyArrays: false,
            },
          },
          {
            $match: {
              $or: [
                { "downloadHistory.status": "completed" },
                { "downloadHistory.status": { $exists: false } },
                { "downloadHistory.status": "" },
              ],
            },
          },
          {
            $match: {
              "downloadHistory.eventId": { $type: "string", $ne: "" },
              "downloadHistory.productSlug": { $type: "string", $ne: "" },
            },
          },
          {
            $group: {
              _id: "$downloadHistory.eventId",
              leadId: { $first: "$_id" },
              productSlug: { $first: "$downloadHistory.productSlug" },
              productName: { $first: "$downloadHistory.productName" },
            },
          },
          {
            $group: {
              _id: "$productSlug",
              productName: { $first: "$productName" },
              downloads: { $sum: 1 },
              uniqueCustomers: { $addToSet: "$leadId" },
            },
          },
          { $set: { uniqueCustomers: { $size: "$uniqueCustomers" } } },
        ],
      },
    },
  ]);

  const activity = new Map();
  for (const row of rows[0]?.views || []) {
    activity.set(row._id, {
      productSlug: row._id,
      productName: row.productName,
      views: row.views,
      downloads: 0,
      uniqueViewCustomers: row.uniqueCustomers || 0,
      uniqueDownloadCustomers: 0,
    });
  }
  for (const row of rows[0]?.downloads || []) {
    const existing = activity.get(row._id) || {
      productSlug: row._id,
      productName: row.productName,
      views: 0,
      downloads: 0,
      uniqueViewCustomers: 0,
      uniqueDownloadCustomers: 0,
    };
    existing.downloads = row.downloads;
    existing.uniqueDownloadCustomers = row.uniqueCustomers || 0;
    if (!existing.productName) existing.productName = row.productName;
    activity.set(row._id, existing);
  }
  return Array.from(activity.values()).sort(
    (a, b) =>
      b.views - a.views ||
      b.downloads - a.downloads ||
      String(a.productSlug).localeCompare(String(b.productSlug)),
  );
};

export const latestContent = (limit = 6) => {
  const Model = mongoose.models.ContentEntry;
  return Model
    ? Model.find({}).sort({ updatedAt: -1 }).limit(limit).lean()
    : Promise.resolve([]);
};

export const getBrochureAnalyticsSeries = async (period = "30d", from = "", to = "") => {
  const Model = mongoose.models.Lead || BrochureLead;
  if (!Model) return { views: [], downloads: [], granularity: "day" };

  const now = new Date();
  const range = getPeriodRange(period, from, to);
  let start = range?.start || null;
  if (!start) {
    const earliest = await Model.aggregate([
      { $project: { dates: { $concatArrays: [
        { $ifNull: [{ $map: { input: "$viewHistory", as: "e", in: "$$e.viewedAt" } }, []] },
        { $ifNull: [{ $map: { input: "$downloadHistory", as: "e", in: "$$e.downloadedAt" } }, []] },
      ] } } },
      { $unwind: "$dates" },
      { $match: { dates: { $type: "date", $lte: now } } },
      { $sort: { dates: 1 } },
      { $limit: 1 },
    ]);
    if (earliest[0]?.dates) start = earliest[0].dates;
  }
  if (start) {
    start = new Date(Date.UTC(
      start.getUTCFullYear(),
      start.getUTCMonth(),
      start.getUTCDate(),
      0,
      0,
      0,
      0,
    ));
  }
  const dateMatch = start ? { $gte: start, $lte: now } : { $lte: now };
  const dateFormat = "%Y-%m-%d";
  const views = await Model.aggregate([
    { $unwind: "$viewHistory" },
    {
      $match: {
        "viewHistory.eventId": { $type: "string", $ne: "" },
        "viewHistory.viewedAt": dateMatch,
      },
    },
    {
      $group: {
        _id: "$viewHistory.eventId",
        viewedAt: { $first: "$viewHistory.viewedAt" },
        leadId: { $first: "$_id" },
        firstName: { $first: "$firstName" },
        lastName: { $first: "$lastName" },
        productName: { $first: "$viewHistory.productName" },
        productSlug: { $first: "$viewHistory.productSlug" },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: dateFormat, date: "$viewedAt", timezone: "UTC" } },
        count: { $sum: 1 },
        records: {
          $push: {
            eventId: "$_id",
            leadId: "$leadId",
            customerName: {
              $trim: { input: { $concat: [{ $ifNull: ["$firstName", ""] }, " ", { $ifNull: ["$lastName", ""] }] } },
            },
            productName: "$productName",
            productSlug: "$productSlug",
            timestamp: "$viewedAt",
          },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  const downloads = await Model.aggregate([
    { $unwind: "$downloadHistory" },
    {
      $match: {
        "downloadHistory.eventId": { $type: "string", $ne: "" },
        "downloadHistory.downloadedAt": dateMatch,
        $or: [
          { "downloadHistory.status": "completed" },
          { "downloadHistory.status": { $exists: false } },
          { "downloadHistory.status": "" },
        ],
      },
    },
    {
      $group: {
        _id: "$downloadHistory.eventId",
        downloadedAt: { $first: "$downloadHistory.downloadedAt" },
        leadId: { $first: "$_id" },
        firstName: { $first: "$firstName" },
        lastName: { $first: "$lastName" },
        email: { $first: "$email" },
        companyName: { $first: "$companyName" },
        productName: { $first: "$downloadHistory.productName" },
        productSlug: { $first: "$downloadHistory.productSlug" },
        status: { $first: "$downloadHistory.status" },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: dateFormat, date: "$downloadedAt", timezone: "UTC" } },
        count: { $sum: 1 },
        records: {
          $push: {
            eventId: "$_id",
            leadId: "$leadId",
            customerName: {
              $trim: { input: { $concat: [{ $ifNull: ["$firstName", ""] }, " ", { $ifNull: ["$lastName", ""] }] } },
            },
            email: "$email",
            companyName: "$companyName",
            productName: "$productName",
            productSlug: "$productSlug",
            status: { $ifNull: ["$status", "completed"] },
            timestamp: "$downloadedAt",
          },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const fillDailySeries = (rows) => {
    if (!start) return rows.map((row) => ({
      date: row._id,
      count: row.count,
      records: row.records || [],
    }));
    const counts = new Map(rows.map((row) => [row._id, row]));
    const points = [];
    const cursor = new Date(start);
    const end = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      0,
      0,
      0,
      0,
    ));
    while (cursor <= end) {
      const date = cursor.toISOString().slice(0, 10);
      const row = counts.get(date);
      points.push({
        date,
        count: row?.count || 0,
        records: row?.records || [],
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return points;
  };

  return {
    granularity: "day",
    views: fillDailySeries(views),
    downloads: fillDailySeries(downloads),
  };
};

export const getStatusDistributions = async (period = "30d", from = "", to = "") => {
  const range = getPeriodRange(period, from, to);
  const dateFilter = range
    ? { createdAt: { $gte: range.start, $lte: range.end } }
    : {};
  const [enquiries, drawingRequests] = await Promise.all([
    Enquiry.aggregate([
      { $match: dateFilter },
      { $group: { _id: { $ifNull: ["$status", "Unknown"] }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    DrawingRequest.aggregate([
      { $match: dateFilter },
      { $group: { _id: { $ifNull: ["$status", "Unknown"] }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
  ]);
  return {
    enquiries: enquiries.map((row) => ({ status: row._id, count: row.count })),
    drawingRequests: drawingRequests.map((row) => ({ status: row._id, count: row.count })),
  };
};

export const getRecentActivity = async (limit = 20) => {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 20, 50));
  const Model = mongoose.models.Lead || BrochureLead;
  const [auditRows, leads, downloads, views, enquiries, requests, products, blogs, events] =
    await Promise.all([
      AuditLog.find({}).populate("adminId", "name email").sort({ timestamp: -1 }).limit(safeLimit).lean(),
      Model ? Model.find({}).sort({ createdAt: -1 }).limit(6).lean() : Promise.resolve([]),
      latestDownloads(6),
      latestViews(6),
      Enquiry.find({}).sort({ createdAt: -1 }).limit(6).lean(),
      DrawingRequest ? DrawingRequest.find({}).sort({ createdAt: -1 }).limit(6).lean() : Promise.resolve([]),
      Product.find({}).sort({ createdAt: -1 }).limit(6).lean(),
      BlogPost.find({}).sort({ createdAt: -1 }).limit(6).lean(),
      NewsEvent.find({}).sort({ createdAt: -1 }).limit(6).lean(),
    ]);

  const activity = [];
  for (const row of auditRows) {
    activity.push({
      id: String(row._id),
      type: row.action,
      category: row.entityType === "Enquiry" ? "Enquiry" : "Drawing Request",
      title: row.action === "enquiry.status_changed" ? "Enquiry status changed" : "Drawing request updated",
      entityName: String(row.metadata?.newStatus || row.entityType),
      description: row.metadata?.previousStatus
        ? `${row.metadata.previousStatus} changed to ${row.metadata.newStatus}`
        : "Administrative status or assignment updated",
      timestamp: row.timestamp,
      adminName: row.adminId?.name || row.adminId?.email || "Administrator",
      link: row.entityType === "Enquiry" ? `/enquiries/${row.entityId}` : `/drawing-requests/${row.entityId}`,
    });
  }
  for (const lead of leads) {
    activity.push({
      id: `lead-created-${lead._id}`,
      type: "lead.created",
      category: "Lead",
      title: "New lead received",
      entityName: lead.brochureName || lead.productName || `${lead.firstName || ""} ${lead.lastName || ""}`.trim() || "Lead",
      description: lead.companyName || lead.email || "Customer submitted a lead",
      timestamp: lead.createdAt,
      link: `/leads/${lead._id}`,
    });
  }
  for (const row of downloads) {
    activity.push({
      id: `download-${row.eventId}`,
      type: "brochure.downloaded",
      category: "Brochure",
      title: "Brochure downloaded",
      entityName: row.productName || row.brochureName || "Brochure",
      description: row.customerName ? `Downloaded by ${row.customerName}` : "Successful download recorded",
      timestamp: row.downloadedAt,
      link: row.leadId ? `/leads/${row.leadId}` : "/brochures",
    });
  }
  for (const row of views) {
    activity.push({
      id: `view-${row.eventId}`,
      type: "brochure.viewed",
      category: "Brochure",
      title: "Brochure viewed",
      entityName: row.productName || "Brochure",
      description: row.leadName?.trim() ? `Viewed by ${row.leadName.trim()}` : "Successful brochure view recorded",
      timestamp: row.viewedAt,
      link: row.leadId ? `/leads/${row.leadId}` : "/brochures",
    });
  }
  for (const row of enquiries) {
    activity.push({
      id: `enquiry-${row._id}`,
      type: "enquiry.created",
      category: "Enquiry",
      title: "Enquiry submitted",
      entityName: row.fullName || row.company || "Enquiry",
      description: row.requirement || row.company || "Customer enquiry received",
      timestamp: row.createdAt,
      link: `/enquiries/${row._id}`,
    });
  }
  for (const row of requests) {
    activity.push({
      id: `drawing-${row._id}`,
      type: "drawing.created",
      category: "Drawing Request",
      title: "Drawing request received",
      entityName: row.fullName || row.companyName || "Drawing request",
      description: row.requirement || "Technical drawing requested",
      timestamp: row.createdAt,
      link: `/drawing-requests/${row._id}`,
    });
  }
  for (const row of products) {
    activity.push({
      id: `product-created-${row._id}`,
      type: "product.created",
      category: "Catalog",
      title: "Product created",
      entityName: row.name,
      description: row.slug || "New catalog record",
      timestamp: row.createdAt,
      link: `/products/${row._id}`,
    });
  }
  for (const row of blogs) {
    activity.push({
      id: `blog-${row._id}`,
      type: "blog.created",
      category: "Content",
      title: "Blog or content record",
      entityName: row.title || "Blog post",
      description: row.status ? `Status: ${row.status}` : "Content record",
      timestamp: row.createdAt,
      link: `/blog/${row._id}`,
    });
  }
  for (const row of events) {
    activity.push({
      id: `event-${row._id}`,
      type: "event.created",
      category: "Events",
      title: "Event or exhibition record",
      entityName: row.title || "Event",
      description: row.status ? `Status: ${row.status}` : "Event record",
      timestamp: row.createdAt,
      link: `/events/${row._id}`,
    });
  }

  return activity
    .filter((row) => row.timestamp)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, safeLimit);
};

// Provide latest materials preview if needed by the frontend
export const latestMaterials = (limit = 6) =>
  Material.find({}).sort({ createdAt: -1 }).limit(limit).lean();

// Count enquiries (admin leads)
export const countLeads = () => {
  const Model = mongoose.models.Lead || BrochureLead;
  return Model ? Model.countDocuments({}) : Promise.resolve(0);
};

export default {
  countProducts,
  countCategories,
  countBrands,
  countMaterials,
  countSubcategories,
  countBrochureDownloads,
  countBrochureViews,
  countUniqueBrochureProducts,
  countVerifiedLeads,
  countLeads,
  countDrawingRequests,
  countEnquiries,
  countUsers,
  countRoles,
  countContent,
  countEvents,
  latestProducts,
  latestLeads,
  latestDownloads,
  latestViews,
  latestMaterials,
  latestContent,
  brochureProductActivity,
  getBrochureAnalyticsSeries,
  getRecentActivity,
  getStatusDistributions,
  getPeriodRange,
  countCreatedInPeriod,
};
