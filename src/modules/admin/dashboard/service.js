import * as repo from "./repository.js";

export const getDashboard = async () => {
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
    totalMediaLibrary,
    totalUsers,
    totalRoles,
    totalIndustries,
    totalBlog,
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
    repo.countMediaLibrary(),
    repo.countUsers(),
    repo.countRoles(),
    repo.countIndustries(),
    repo.countBlog(),
    repo.countEvents(),
    repo.countPublishedEvents(),
    repo.countDraftEvents(),
    repo.countUpcomingEvents(),
  ]);

  // Fetch small preview lists used on the dashboard
  const [
    latestProducts,
    latestLeads,
    latestDownloads,
    latestViews,
    latestMaterials,
    latestContentEntries,
    brochureProductActivity,
  ] = await Promise.all([
    repo.latestProducts(10),
    repo.latestLeads(10),
    repo.latestDownloads(6),
    repo.latestViews(6),
    repo.latestMaterials(6),
    repo.latestContent(6),
    repo.brochureProductActivity(),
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
    "brochure-downloads": totalBrochureDownloads,
    "brochure-views": totalBrochureViews,
    "unique-products-viewed": brochureUniqueProducts.viewed,
    "unique-products-downloaded": brochureUniqueProducts.downloaded,
    "verified-leads": totalVerifiedLeads,
    "media-library": totalMediaLibrary,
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

  return {
    counts,
    latestProducts,
    latestLeads,
    latestDownloads,
    latestViews,
    brochureProductActivity,
    latestMaterials,
    latestContent: latestContentEntries,
    recentActivity: [],
  };
};

export default { getDashboard };
