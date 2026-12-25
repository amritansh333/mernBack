import * as repo from "./repository.js";
import mongoose from "mongoose";
import BrochureLead from "../../brochure/models/Lead.js";
import Product from "../../../models/Product.js";
import Enquiry from "../../enquiries/models/Enquiry.js";
import DrawingRequest from "../../drawingRequests/models/DrawingRequest.js";
import NewsEvent from "../../../models/NewsEvent.js";
import BlogPost from "../../../models/BlogPost.js";

export const getDashboard = async ({ search = "", period = "30d", status = "all", from = "", to = "" } = {}) => {
  // Fetch core counts in parallel
  const [
    totalProducts,
    totalCategories,
    totalBrands,
    totalMaterials,
    totalSubcategories,
    totalBrochureDownloads,
    totalBrochureViews,
    brochureUniqueProducts,
    totalVerifiedLeads,
    totalLeads,
    totalDrawingRequests,
    totalEnquiries,
    totalUsers,
    totalRoles,
    totalIndustries,
    totalBlog,
    publishedBlog,
    productViews,
    events,
    publishedEvents,
    draftEvents,
    upcomingEvents,
  ] = await Promise.all([
    repo.countProducts(),
    repo.countCategories(),
    repo.countBrands(),
    repo.countMaterials(),
    repo.countSubcategories(),
    repo.countBrochureDownloads(),
    repo.countBrochureViews(),
    repo.countUniqueBrochureProducts(),
    repo.countVerifiedLeads(),
    repo.countLeads(),
    repo.countDrawingRequests(),
    repo.countEnquiries(),
    repo.countUsers(),
    repo.countRoles(),
    repo.countIndustries(),
    repo.countBlog(),
    repo.countPublishedBlog(),
    repo.countProductViews(),
    repo.countEvents(),
    repo.countPublishedEvents(),
    repo.countDraftEvents(),
    repo.countUpcomingEvents(),
  ]);

  // Fetch small preview lists used on the dashboard
  const [
    latestProducts,
    latestEnquiries,
    latestDrawingRequests,
    latestLeads,
    latestDownloads,
    latestViews,
    latestMaterials,
    latestContentEntries,
    brochureProductActivity,
    brochureAnalytics,
    recentActivity,
    statusDistributions,
  ] = await Promise.all([
    repo.latestProducts(10),
    repo.latestEnquiries(6),
    repo.latestDrawingRequests(6),
    repo.latestLeads(10),
    repo.latestDownloads(6),
    repo.latestViews(6),
    repo.latestMaterials(6),
    repo.latestContent(6),
    repo.brochureProductActivity(),
    repo.getBrochureAnalyticsSeries(period, from, to),
    repo.getRecentActivity(20),
    repo.getStatusDistributions(period, from, to),
  ]);

  // Build a keyed counts map that matches admin resource keys used by the frontend
  const counts = {
    products: totalProducts,
    categories: totalCategories,
    industries: totalIndustries,
    subcategories: totalSubcategories,
    brands: totalBrands,
    materials: totalMaterials,
    blog: totalBlog,
    "blogs-published": publishedBlog,
    "product-views": productViews,
    "brochure-downloads": totalBrochureDownloads,
    "brochure-views": totalBrochureViews,
    "unique-products-viewed": brochureUniqueProducts.viewed,
    "unique-products-downloaded": brochureUniqueProducts.downloaded,
    "verified-leads": totalVerifiedLeads,
    leads: totalLeads,
    "drawing-requests": totalDrawingRequests,
    enquiries: totalEnquiries,
    users: totalUsers,
    roles: totalRoles,
    content: await repo.countContent(),
    events,
    "events-published": publishedEvents,
    "events-draft": draftEvents,
    "events-upcoming": upcomingEvents,
  };

  const unverifiedLeads = Math.max(0, totalLeads - totalVerifiedLeads);

  const normalizedSearch = String(search || "").trim().toLowerCase();
  const matchesSearch = (values) =>
    !normalizedSearch ||
    values.some((value) =>
      String(value || "").toLowerCase().includes(normalizedSearch),
    );
  const filteredProducts = normalizedSearch
    ? latestProducts.filter((row) =>
        matchesSearch([
          row.name,
          row.slug,
          row.category?.name,
          row.subCategory?.name,
          row.brand?.name,
        ]),
      )
    : latestProducts;
  const filteredLeads = latestLeads.filter((row) => {
    const verificationStatus =
      row.status === "otp_verified" ||
      row.status === "verified" ||
      row.status === "download_authorized" ||
      Boolean(row.verifiedAt);
    if (status === "verified" && !verificationStatus) return false;
    if (status === "unverified" && verificationStatus) return false;
    if (
      normalizedSearch &&
      !matchesSearch([
        row.firstName,
        row.lastName,
        row.companyName,
        row.email,
        row.mobileNumber,
        row.productName,
        row.brochureName,
      ])
    ) {
      return false;
    }
    return true;
  });
  const filteredDownloads = normalizedSearch
    ? latestDownloads.filter((row) =>
        matchesSearch([
          row.customerName,
          row.companyName,
          row.email,
          row.productName,
          row.brochureName,
          row.productSlug,
        ]),
      )
    : latestDownloads;

  return {
    counts,
    latestProducts: filteredProducts,
    latestEnquiries,
    latestDrawingRequests,
    latestLeads: filteredLeads,
    latestDownloads: filteredDownloads,
    latestViews: normalizedSearch
      ? latestViews.filter((row) =>
          matchesSearch([row.name, row.productName, row.leadName, row.productSlug]),
        )
      : latestViews,
    brochureProductActivity,
    latestMaterials,
    latestContent: latestContentEntries,
    brochureAnalytics,
    verifiedLeads: {
      verified: totalVerifiedLeads,
      unverified: unverifiedLeads,
    },
    statusDistributions,
    recentActivity,
    period,
  };
};

export default { getDashboard };
