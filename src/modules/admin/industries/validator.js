export const validatePagination = (query = {}) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.max(1, Math.min(200, Number(query.limit) || 20));
  return { page, limit };
};

export const slugifyIndustry = (value = "") =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const normalizeIndustryPayload = (payload = {}) => {
  const raw = payload && typeof payload === "object" ? payload : {};
  const seoInput = raw.seo && typeof raw.seo === "object" ? raw.seo : {};
  const keywords = Array.isArray(raw.keywords)
    ? raw.keywords
    : typeof raw.keywords === "string"
      ? raw.keywords.split(",")
      : Array.isArray(seoInput.keywords)
        ? seoInput.keywords
        : typeof seoInput.keywords === "string"
          ? seoInput.keywords.split(",")
          : [];

  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name) {
    throw { status: 400, message: "Industry name is required" };
  }

  const slugValue =
    typeof raw.slug === "string" ? raw.slug.trim().toLowerCase() : "";
  const slug = slugValue || slugifyIndustry(name);
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw {
      status: 400,
      message: "Slug must be lowercase, URL-safe, and use hyphen separators",
    };
  }

  const cleanString = (value) =>
    typeof value === "string" ? value.trim() : "";
  const cleanStringArray = (value) =>
    Array.isArray(value)
      ? value
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean)
      : [];
  const normalized = {
    name,
    title: cleanString(raw.title) || name,
    slug,
    subtitle: cleanString(raw.subtitle),
    intro: cleanString(raw.intro),
    capabilities: cleanStringArray(raw.capabilities),
    details: Array.isArray(raw.details)
      ? raw.details
          .map((item) => ({
            product: {
              name: cleanString(item?.product?.name),
              use: cleanStringArray(item?.product?.use),
              path: cleanString(item?.product?.path),
            },
          }))
          .filter((item) => item.product.name)
      : [],
    materials: Array.isArray(raw.materials)
      ? raw.materials
          .map((item) => ({
            name: cleanString(item?.name),
            path: cleanString(item?.path),
          }))
          .filter((item) => item.name)
      : [],
    standards: cleanStringArray(raw.standards),
    order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : 0,
    path: cleanString(raw.path) || `/industries/${slug}`,
    description: cleanString(raw.description),
    seo: {
      metaTitle: cleanString(seoInput.metaTitle),
      metaDescription: cleanString(seoInput.metaDescription),
      keywords: keywords
        .map((keyword) => String(keyword).trim())
        .filter(Boolean),
      canonicalPath: cleanString(seoInput.canonicalPath),
      ogTitle: cleanString(seoInput.ogTitle),
      ogDescription: cleanString(seoInput.ogDescription),
      ogImage: cleanString(seoInput.ogImage),
      ogType: cleanString(seoInput.ogType) || "website",
      twitterCard: cleanString(seoInput.twitterCard) || "summary_large_image",
      twitterTitle: cleanString(seoInput.twitterTitle),
      twitterDescription: cleanString(seoInput.twitterDescription),
      twitterImage: cleanString(seoInput.twitterImage),
    },
  };
  return normalized;
};

export default {
  validatePagination,
  slugifyIndustry,
  normalizeIndustryPayload,
};
