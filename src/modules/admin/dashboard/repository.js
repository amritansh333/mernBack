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
import * as mediaService from "../media-library/service.js";
import NewsEvent from "../../../models/NewsEvent.js";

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

// Additional optional counts: drawing requests, quote requests, media library, users, roles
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

export const countMediaLibrary = async () => {
  const Model = mongoose.models.Media || mongoose.models.Upload;
  if (Model) return Model.countDocuments({});
  // fallback to filesystem-based media library if no DB model
  try {
    const total = await mediaService.countMedia();
    return total;
  } catch (err) {
    return 0;
  }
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
  Product.find({}).sort({ createdAt: -1 }).limit(limit).lean();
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
    $or: [{ status: "otp_verified" }, { verifiedAt: { $ne: null } }],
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
  countMediaLibrary,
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
};
