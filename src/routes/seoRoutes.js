import express from "express";
import Category from "../models/Category.js";
import SubCategory from "../models/SubCategory.js";
import Brand from "../models/Brand.js";
import Product from "../models/Product.js";
import BlogPost from "../models/BlogPost.js";
import NewsEvent from "../models/NewsEvent.js";
import Industry from "../models/Industry.js";
import Material from "../models/Material.js";
import ManufacturingCapability from "../models/ManufacturingCapability.js";
import {
  getMachineComponentsPage,
  getMachineComponentSubcategoryPage,
} from "../modules/machineComponents/services/machineComponentCatalogService.js";
import env from "../config/env.js";

const router = express.Router();

const STATIC_PAGES = {
  "/": [
    "Khanna Polyrib Pvt. Ltd.",
    "Engineering Thermoplastic Solutions.",
    "website",
  ],
  "/about": [
    "About Us | Khanna Polyrib Pvt. Ltd.",
    "Learn about Khanna Polyrib Pvt. Ltd. and its thermoplastic engineering capabilities.",
    "website",
  ],
  "/products": [
    "Thermoplastic Products | Khanna Polyrib Pvt. Ltd.",
    "Explore Khanna Polyrib thermoplastic products, categories, subcategories and brands.",
    "website",
  ],
  "/blog": [
    "Blog | Khanna Polyrib Pvt. Ltd.",
    "Read articles and insights from Khanna Polyrib Pvt. Ltd.",
    "website",
  ],
  "/events": [
    "Events | Khanna Polyrib Pvt. Ltd.",
    "View news and events from Khanna Polyrib Pvt. Ltd.",
    "website",
  ],
  "/careers": [
    "Careers | Khanna Polyrib Pvt. Ltd.",
    "Explore career opportunities at Khanna Polyrib Pvt. Ltd.",
    "website",
  ],
  "/contact": [
    "Contact Us | Khanna Polyrib Pvt. Ltd.",
    "Contact Khanna Polyrib Pvt. Ltd.",
    "website",
  ],
  "/csr": [
    "Corporate Social Responsibility | Khanna Polyrib Pvt. Ltd.",
    "Learn about the corporate social responsibility initiatives of Khanna Polyrib Pvt. Ltd.",
    "website",
  ],
  "/industries": [
    "Industries | Khanna Polyrib Pvt. Ltd.",
    "Explore industries served with Khanna Polyrib thermoplastic solutions.",
    "website",
  ],
  "/materials": [
    "Materials | Khanna Polyrib Pvt. Ltd.",
    "Explore thermoplastic materials and grades from Khanna Polyrib Pvt. Ltd.",
    "website",
  ],
  "/tools/material-selector": [
    "Material Selector | Khanna Polyrib Pvt. Ltd.",
    "Compare and select suitable thermoplastic materials.",
    "website",
  ],
  "/resources": [
    "Resources | Khanna Polyrib Pvt. Ltd.",
    "Access brochures and technical resources from Khanna Polyrib Pvt. Ltd.",
    "website",
  ],
  "/manufacturing-capabilities": [
    "Manufacturing Capabilities | Khanna Polyrib Pvt. Ltd.",
    "Explore manufacturing capabilities and services at Khanna Polyrib Pvt. Ltd.",
    "website",
  ],
  "/privacy-policy": [
    "Privacy Policy | Khanna Polyrib Pvt. Ltd.",
    "Read the privacy policy of Khanna Polyrib Pvt. Ltd.",
    "website",
  ],
  "/terms-and-conditions": [
    "Terms and Conditions | Khanna Polyrib Pvt. Ltd.",
    "Read the terms and conditions of Khanna Polyrib Pvt. Ltd.",
    "website",
  ],
  "/products/thermoplastics-semi-finished-products/custom-sized-plastic-sheets":
    [
      "Customised Plastic Sheets | Khanna Polyrib Pvt. Ltd.",
      "Explore customised plastic sheets cut to custom length, width and thickness by Khanna Polyrib Pvt. Ltd.",
      "website",
    ],
};

const MACHINE_COMPONENT_ROOT = "/products/thermoplastics-machine-components";
const machineCache = new Map();
const MACHINE_CACHE_MS = 30 * 1000;

const PRIVATE_PATH_PREFIXES = [
  "/api/",
  "/admin",
  "/login",
  "/forgot-password",
  "/reset-password",
  "/unauthorized",
  "/dashboard",
  "/brochure/view",
  "/brochure/view/",
  "/brochure/view-resource",
  "/brochure/view-resource/",
];
const NOINDEX_FOLLOW_PATHS = ["/tools/material-selector"];

const publicIndexingAllowed = () =>
  env.seoStagingMode !== true &&
  env.seoIndexingEnabled === true &&
  Boolean(getSiteUrl());

const isPrivatePath = (path) =>
  PRIVATE_PATH_PREFIXES.some((prefix) =>
    prefix.endsWith("/")
      ? path.startsWith(prefix)
      : path === prefix || path.startsWith(`${prefix}/`),
  );

const isNoindexFollowPath = (path) => NOINDEX_FOLLOW_PATHS.includes(path);

const isMachineComponentPath = (path) =>
  normalizePath(path) === MACHINE_COMPONENT_ROOT ||
  normalizePath(path)?.startsWith(`${MACHINE_COMPONENT_ROOT}/`) === true;

const normalizePath = (value) => {
  if (typeof value !== "string" || value.length > 2000) return null;
  if (value.includes("\0") || value.includes("\\") || /%2f|%5c/i.test(value))
    return null;
  let decoded;
  try {
    decoded = decodeURIComponent(value.trim());
  } catch {
    return null;
  }
  if (!decoded.startsWith("/")) decoded = `/${decoded}`;
  if (decoded.includes("\\") || decoded.includes("\0")) return null;
  const [pathname] = decoded.split("?");
  if (
    pathname.includes("//") ||
    /(?:^|\/)\.{1,2}(?:\/|$)/.test(pathname) ||
    /[^a-zA-Z0-9/_\-:.]/.test(pathname)
  )
    return null;
  const normalized = `/${pathname.split("/").filter(Boolean).join("/")}`;
  return normalized === "/" ? "/" : normalized;
};

const text = (value) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
const firstText = (value) =>
  Array.isArray(value) ? text(value.find((item) => text(item))) : text(value);
const absoluteUrl = (value, baseUrl) => {
  const raw = text(value);
  if (!baseUrl) return "";
  if (!raw) return `${baseUrl}/polyrib.png`;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.hostname === "localhost" ||
        url.hostname === "127.0.0.1" ||
        url.hostname === "::1"
      )
        return `${baseUrl}/polyrib.png`;
      return url.toString();
    } catch {
      return `${baseUrl}/polyrib.png`;
    }
  }
  if (
    raw.startsWith("/uploads/drawings") ||
    raw.startsWith("/api/") ||
    raw.startsWith("/admin") ||
    raw.startsWith("/brochure/")
  )
    return `${baseUrl}/polyrib.png`;
  if (raw.startsWith("/")) return `${baseUrl}${raw}`;
  const normalized = raw.replace(/^\.?\//, "");
  if (
    !normalized ||
    normalized.includes("../") ||
    normalized.includes("..\\") ||
    normalized.includes("\0")
  ) {
    return `${baseUrl}/polyrib.png`;
  }
  return `${baseUrl}/${normalized}`;
};
const getSiteUrl = () => text(env.publicSiteUrl).replace(/\/+$/, "");

const cleanJsonLd = (value) => {
  if (Array.isArray(value)) {
    return value
      .map(cleanJsonLd)
      .filter((item) => item !== undefined && item !== null && item !== "");
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, item]) => [key, cleanJsonLd(item)])
        .filter(
          ([, item]) =>
            item !== undefined &&
            item !== null &&
            item !== "" &&
            !(
              typeof item === "object" &&
              !Array.isArray(item) &&
              Object.keys(item).length === 0
            ),
        ),
    );
  }
  return value === undefined || Number.isNaN(value) ? undefined : value;
};

const baseMetadata = (
  path,
  title,
  description,
  type = "website",
  image = "",
  jsonLd = [],
) => {
  const siteUrl = getSiteUrl();
  const isPrivate = isPrivatePath(path);
  const isNoindexFollow = isNoindexFollowPath(path);
  const canonical = !isPrivate && siteUrl ? `${siteUrl}${path}` : "";
  const robots = isPrivate
    ? "noindex, nofollow"
    : isNoindexFollow
      ? "noindex, follow"
      : publicIndexingAllowed()
        ? "index, follow"
        : "noindex, nofollow";
  return {
    title: text(title) || env.siteName,
    description: text(description) || "Engineering Thermoplastic Solutions.",
    canonical,
    robots,
    og: {
      title: text(title) || env.siteName,
      description: text(description) || "Engineering Thermoplastic Solutions.",
      type,
      url: canonical,
      image: absoluteUrl(image, siteUrl),
      siteName: env.siteName,
      locale: "en_US",
    },
    twitter: {
      card: "summary_large_image",
      title: text(title) || env.siteName,
      description: text(description) || "Engineering Thermoplastic Solutions.",
      image: absoluteUrl(image, siteUrl),
    },
    jsonLd: jsonLd
      .map(cleanJsonLd)
      .filter((item) => item && Object.keys(item).length > 0),
  };
};

const breadcrumbLd = (path, labels) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: labels.map((label, index) => {
    const cumulative = `/${path.split("/").filter(Boolean).slice(0, index).join("/")}`;
    const itemPath =
      index === labels.length - 1
        ? path
        : cumulative === "/"
          ? "/"
          : cumulative;
    const item = {
      "@type": "ListItem",
      position: index + 1,
      name: label,
    };
    if (getSiteUrl()) item.item = `${getSiteUrl()}${itemPath}`;
    return item;
  }),
});

const resolveStatic = (path) => {
  if (isPrivatePath(path)) {
    return baseMetadata(
      path,
      env.siteName,
      "Private or utility page.",
      "website",
      "",
      [],
    );
  }
  const configured = STATIC_PAGES[path];
  if (configured) {
    const jsonLd =
      path === "/" && getSiteUrl()
        ? [
            {
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: env.siteName,
              url: getSiteUrl(),
            },
            {
              "@context": "https://schema.org",
              "@type": "Organization",
              name: env.siteName,
              url: getSiteUrl(),
              logo: `${getSiteUrl()}/polyrib.png`,
            },
          ]
        : [];
    return baseMetadata(
      path,
      configured[0],
      configured[1],
      configured[2],
      "",
      jsonLd,
    );
  }
  return null;
};

const resolveDetail = async (path) => {
  const segments = path.split("/").filter(Boolean);

  if (segments[0] === "blog" && segments.length === 2) {
    const post = await BlogPost.findOne({
      slug: segments[1],
      status: "published",
    }).lean();
    if (!post) return null;
    const title =
      text(post.seo?.metaTitle) || `${post.title} | ${env.siteName}`;
    const description =
      text(post.seo?.metaDescription) || post.excerpt || post.intro;
    const ld = {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description,
      image: absoluteUrl(post.image, getSiteUrl()),
      author: { "@type": "Organization", name: env.siteName },
    };
    if (post.publishedAt) ld.datePublished = post.publishedAt;
    if (getSiteUrl()) ld.mainEntityOfPage = `${getSiteUrl()}${path}`;
    return baseMetadata(path, title, description, "article", post.image, [
      ld,
      breadcrumbLd(path, [env.siteName, "Blog", post.title]),
    ]);
  }

  if (segments[0] === "events" && segments.length === 2) {
    const event = await NewsEvent.findOne({
      slug: segments[1],
      type: "Event",
      status: "published",
    }).lean();
    if (!event) return null;
    const title =
      text(event.seo?.metaTitle) || `${event.title} | ${env.siteName}`;
    const description = text(event.seo?.metaDescription) || event.excerpt;
    const ld = {
      "@context": "https://schema.org",
      "@type": "Event",
      name: event.title,
      description,
      image: absoluteUrl(event.coverImage, getSiteUrl()),
    };
    if (event.event?.startDate) ld.startDate = event.event.startDate;
    if (event.event?.endDate) ld.endDate = event.event.endDate;
    if (event.event?.location)
      ld.location = { "@type": "Place", name: event.event.location };
    return baseMetadata(path, title, description, "article", event.coverImage, [
      ld,
      breadcrumbLd(path, [env.siteName, "Events", event.title]),
    ]);
  }

  if (segments[0] === "industries" && segments.length === 2) {
    const item = await Industry.findOne({ slug: segments[1] }).lean();
    if (!item) return null;
    const title =
      text(item.seo?.metaTitle) ||
      `${item.title || item.name} | ${env.siteName}`;
    const description =
      text(item.seo?.metaDescription) ||
      item.description ||
      item.subtitle ||
      item.intro;
    return baseMetadata(
      path,
      title,
      description,
      "website",
      item.seo?.ogImage || item.image,
      [
        breadcrumbLd(path, [
          env.siteName,
          "Industries",
          item.title || item.name,
        ]),
      ],
    );
  }

  if (segments[0] === "materials" && segments.length === 2) {
    const item = await Material.findOne({ slug: segments[1] }).lean();
    if (!item) return null;
    const title =
      text(item.seo?.metaTitle) ||
      `${item.title || item.name} | ${env.siteName}`;
    const description =
      text(item.seo?.metaDescription) ||
      item.description ||
      item.tagline ||
      firstText(item.desc);
    return baseMetadata(
      path,
      title,
      description,
      item.seo?.ogType || "website",
      item.seo?.ogImage || "",
      [
        breadcrumbLd(path, [
          env.siteName,
          "Materials",
          item.title || item.name,
        ]),
      ],
    );
  }

  if (segments[0] === "manufacturing-capabilities" && segments.length === 2) {
    const item = await ManufacturingCapability.findOne({
      slug: segments[1],
      status: "published",
    }).lean();
    if (!item) return null;
    const title = text(item.seo?.title) || `${item.title} | ${env.siteName}`;
    const description = text(item.seo?.description) || item.shortDescription;
    const image =
      item.seo?.ogImage ||
      item.media?.find((media) => media.type === "image")?.url;
    return baseMetadata(path, title, description, "website", image, [
      breadcrumbLd(path, [
        env.siteName,
        "Manufacturing Capabilities",
        item.title,
      ]),
    ]);
  }

  if (segments[0] === "products") {
    const machineCacheKey = "machine-page";
    const cachedMachinePage = machineCache.get(machineCacheKey);
    let machinePage =
      cachedMachinePage?.expires > Date.now() ? cachedMachinePage.value : null;
    if (!machinePage) {
      machinePage = await getMachineComponentsPage();
      machineCache.set(machineCacheKey, {
        value: machinePage,
        expires: Date.now() + MACHINE_CACHE_MS,
      });
    }
    const machineData = machinePage?.data;
    const machineRoot = MACHINE_COMPONENT_ROOT;
    if (machineRoot && isMachineComponentPath(path)) {
      if (path === machineRoot) {
        const rootExists =
          machinePage?.success === true &&
          Array.isArray(machineData?.sidebar) &&
          machineData.sidebar.some(
            (node) =>
              node.slug === "thermoplastics-machine-components" &&
              normalizePath(node.path) === machineRoot,
          );
        if (!rootExists) return null;
        const title =
          text(machineData?.seo?.title) ||
          `Machine Components | ${env.siteName}`;
        const description =
          text(machineData?.seo?.description) ||
          "Explore Khanna Polyrib machine components.";
        return baseMetadata(
          path,
          title,
          description,
          "website",
          machineData?.seo?.ogImage,
          [
            breadcrumbLd(path, [
              env.siteName,
              "Products",
              "Machine Components",
            ]),
          ],
        );
      }
      const catalogProduct = Object.entries(machineData?.products || {})
        .map(([slug, product]) => ({ slug, product }))
        .find(
          ({ slug, product }) => slug && normalizePath(product?.path) === path,
        );
      if (catalogProduct) {
        const product = await Product.findOne({
          _id: catalogProduct.product._id,
          slug: catalogProduct.slug,
          isVisible: { $ne: false },
          "machineComponentData.isVisible": { $ne: false },
        }).lean();
        if (!product) return null;
        const title =
          text(product.seo?.metaTitle) || `${product.name} | ${env.siteName}`;
        const description =
          text(product.seo?.metaDescription) ||
          firstText(product.machineComponentData?.description) ||
          firstText(product.description);
        const ld = {
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          description,
          image: absoluteUrl(product.image, getSiteUrl()),
        };
        return baseMetadata(
          path,
          title,
          description,
          "product",
          product.image,
          [
            ld,
            breadcrumbLd(path, [
              env.siteName,
              "Products",
              "Machine Components",
              product.name,
            ]),
          ],
        );
      }
      const subcategoryNode = (machineData?.sidebar || [])
        .flatMap((node) => node.subCategories || [])
        .find((node) => normalizePath(node.path) === path);
      if (!subcategoryNode) return null;
      const subSlug = subcategoryNode.slug;
      let subResult = null;
      try {
        subResult = await getMachineComponentSubcategoryPage(subSlug);
      } catch {
        return null;
      }
      if (
        subResult?.success === true &&
        subResult.data &&
        normalizePath(subResult.data.path) === path &&
        subResult.data.hierarchy?.category?.slug ===
          "thermoplastics-machine-components"
      ) {
        const sub = subResult.data;
        const title =
          text(sub.seo?.metaTitle) ||
          `${sub.heroTitle || sub.name} | ${env.siteName}`;
        const description =
          text(sub.seo?.metaDescription) || firstText(sub.description);
        return baseMetadata(path, title, description, "website", sub.image, [
          breadcrumbLd(path, [
            env.siteName,
            "Products",
            "Machine Components",
            sub.name,
          ]),
        ]);
      }
      return null;
    }

    if (segments.length === 2) {
      const category = await Category.findOne({ slug: segments[1] }).lean();
      if (!category) return null;
      if (
        segments[1] === "thermoplastics-machine-components" ||
        category.experience !== "semi_finished"
      ) {
        return null;
      }
      return baseMetadata(
        path,
        `${category.name} | ${env.siteName}`,
        `${category.name} thermoplastic products by category.`,
        "website",
        category.image,
        [breadcrumbLd(path, [env.siteName, "Products", category.name])],
      );
    }
    if (segments.length === 3) {
      const category = await Category.findOne({ slug: segments[1] }).lean();
      if (!category || category.experience !== "semi_finished") return null;
      const sub = await SubCategory.findOne({
        slug: segments[2],
        category: category._id,
      }).lean();
      if (!sub) return null;
      const title =
        text(sub.seo?.metaTitle) ||
        `${sub.heroTitle || sub.name} | ${env.siteName}`;
      const description =
        text(sub.seo?.metaDescription) ||
        sub.heroSubtitle ||
        firstText(sub.description);
      return baseMetadata(path, title, description, "website", sub.image, [
        breadcrumbLd(path, [env.siteName, "Products", category.name, sub.name]),
      ]);
    }
    if (segments.length === 4) {
      const category = await Category.findOne({ slug: segments[1] }).lean();
      if (!category || category.experience !== "semi_finished") return null;
      const sub = await SubCategory.findOne({
        slug: segments[2],
        category: category._id,
      }).lean();
      if (!sub) return null;
      const brand = await Brand.findOne({
        slug: segments[3],
        subCategory: sub._id,
      }).lean();
      if (!brand) return null;
      const title = `${brand.name} | ${env.siteName}`;
      const description =
        text(brand.description) ||
        `Explore ${brand.name} thermoplastic products.`;
      return baseMetadata(path, title, description, "website", brand.image, [
        breadcrumbLd(path, [
          env.siteName,
          "Products",
          category.name,
          sub.name,
          brand.name,
        ]),
      ]);
    }
    if (segments.length === 5) {
      const category = await Category.findOne({ slug: segments[1] }).lean();
      if (!category || category.experience !== "semi_finished") return null;
      const sub = await SubCategory.findOne({
        slug: segments[2],
        category: category._id,
      }).lean();
      if (!sub) return null;
      const brand = await Brand.findOne({
        slug: segments[3],
        subCategory: sub._id,
      }).lean();
      if (!brand) return null;
      const product = await Product.findOne({
        slug: segments[4],
        isVisible: { $ne: false },
        $or: [
          { experience: "semi_finished" },
          { experience: { $exists: false } },
          { experience: null },
        ],
        category: category._id,
        subCategory: sub._id,
        brand: brand._id,
      }).lean();
      if (!product) return null;
      const title =
        text(product.seo?.metaTitle) || `${product.name} | ${env.siteName}`;
      const description =
        text(product.seo?.metaDescription) || firstText(product.description);
      const ld = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.name,
        description,
        image: absoluteUrl(product.image, getSiteUrl()),
      };
      return baseMetadata(path, title, description, "product", product.image, [
        ld,
        breadcrumbLd(path, [
          env.siteName,
          "Products",
          category.name,
          sub.name,
          brand.name,
          product.name,
        ]),
      ]);
    }
  }

  return null;
};

router.get("/resolve", async (req, res) => {
  const path = normalizePath(req.query.path);
  if (!path)
    return res.status(400).json({ success: false, message: "Invalid path" });
  if (isPrivatePath(path)) {
    return res
      .status(200)
      .json({
        success: true,
        status: 200,
        data: baseMetadata(path, env.siteName, "Private or utility page."),
      });
  }
  try {
    const staticData = resolveStatic(path);
    const data = staticData || (await resolveDetail(path));
    if (!data)
      return res
        .status(404)
        .json({ success: false, message: "Public route not found" });
    return res.status(200).json({ success: true, status: 200, data });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: "SEO resolution failed" });
  }
});

router.get("/sitemap.xml", async (_req, res) => {
  if (
    env.seoStagingMode === true ||
    env.seoIndexingEnabled !== true ||
    !env.sitemapEnabled ||
    !getSiteUrl()
  ) {
    res.set("X-Robots-Tag", "noindex, nofollow");
    res.set("Cache-Control", "no-store");
    return res
      .status(404)
      .type("application/xml")
      .send(
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',
      );
  }
  try {
    const urls = new Set(
      Object.keys(STATIC_PAGES).filter(
        (path) => !isPrivatePath(path) && !isNoindexFollowPath(path),
      ),
    );
    const machinePage = await getMachineComponentsPage();
    const machineRootExists =
      machinePage?.success === true &&
      Array.isArray(machinePage.data?.sidebar) &&
      machinePage.data.sidebar.some(
        (node) =>
          node.slug === "thermoplastics-machine-components" &&
          normalizePath(node.path) === MACHINE_COMPONENT_ROOT,
      );
    if (machineRootExists) urls.add(MACHINE_COMPONENT_ROOT);
    const [
      blogs,
      events,
      industries,
      materials,
      capabilities,
      products,
      categories,
      subcategories,
      brands,
    ] = await Promise.all([
      BlogPost.find({ status: "published" }).select("slug").lean(),
      NewsEvent.find({ type: "Event", status: "published" })
        .select("slug")
        .lean(),
      Industry.find().select("slug").lean(),
      Material.find().select("slug").lean(),
      ManufacturingCapability.find({ status: "published" })
        .select("slug")
        .lean(),
      Product.find({
        isVisible: { $ne: false },
        $or: [
          { experience: "semi_finished" },
          { experience: "machine_components" },
          { experience: { $exists: false } },
          { experience: null },
        ],
      })
        .select("slug path experience category subCategory brand")
        .populate("category subCategory brand", "slug experience")
        .lean(),
      Category.find({ experience: "semi_finished" })
        .select("slug experience")
        .lean(),
      SubCategory.find()
        .select("slug category experience")
        .populate("category", "slug experience")
        .lean(),
      Brand.find()
        .select("slug subCategory experience")
        .populate({
          path: "subCategory",
          populate: { path: "category", select: "slug experience" },
        })
        .lean(),
    ]);
    blogs.forEach((item) => urls.add(`/blog/${item.slug}`));
    events.forEach((item) => urls.add(`/events/${item.slug}`));
    industries.forEach((item) => urls.add(`/industries/${item.slug}`));
    materials.forEach((item) => urls.add(`/materials/${item.slug}`));
    capabilities.forEach((item) =>
      urls.add(`/manufacturing-capabilities/${item.slug}`),
    );
    categories.forEach((item) => {
      urls.add(`/products/${item.slug}`);
    });
    subcategories.forEach((item) => {
      if (
        item.category?.experience === "semi_finished" &&
        item.category?.slug
      ) {
        urls.add(`/products/${item.category.slug}/${item.slug}`);
      }
    });
    brands.forEach((item) => {
      if (
        item.subCategory?.category?.experience === "semi_finished" &&
        item.subCategory?.category?.slug
      ) {
        urls.add(
          `/products/${item.subCategory.category.slug}/${item.subCategory.slug}/${item.slug}`,
        );
      }
    });
    products.forEach((item) => {
      const normalized = normalizePath(item.path);
      if (!normalized) return;
      if (
        (item.experience === "semi_finished" ||
          item.experience === undefined ||
          item.experience === null) &&
        item.category?.slug &&
        item.category?.experience === "semi_finished" &&
        item.subCategory?.slug &&
        item.brand?.slug
      ) {
        const expected = `/products/${item.category.slug}/${item.subCategory.slug}/${item.brand.slug}/${item.slug}`;
        if (normalized === expected) urls.add(normalized);
      }
    });

    if (machineRootExists) {
      Object.values(machinePage?.data?.products || {}).forEach((product) => {
        const normalized = normalizePath(product?.path);
        if (isMachineComponentPath(normalized)) urls.add(normalized);
      });
      const collectMachineSubcategories = (nodes = []) => {
        nodes.forEach((node) => {
          (node.subCategories || []).forEach((subcategory) => {
            const normalized = normalizePath(subcategory?.path);
            if (isMachineComponentPath(normalized)) urls.add(normalized);
          });
        });
      };
      collectMachineSubcategories(machinePage?.data?.sidebar || []);
    }
    const base = env.publicSiteUrl.replace(/\/+$/, "");
    const escapeXml = (value) =>
      String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
      ...urls,
    ]
      .filter(Boolean)
      .sort()
      .map((path) => `  <url><loc>${escapeXml(`${base}${path}`)}</loc></url>`)
      .join("\n")}\n</urlset>`;
    res.set("Content-Type", "application/xml; charset=utf-8");
    res.set("Cache-Control", `public, max-age=${env.sitemapCacheSeconds}`);
    res.set(
      "X-Robots-Tag",
      publicIndexingAllowed() ? "index, follow" : "noindex, nofollow",
    );
    return res.status(200).send(xml);
  } catch (error) {
    res.set("X-Robots-Tag", "noindex, nofollow");
    res.set("Cache-Control", "no-store");
    return res
      .status(500)
      .type("application/xml")
      .send(
        '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',
      );
  }
});

router.get("/robots.txt", (_req, res) => {
  const staging =
    env.seoStagingMode === true ||
    env.seoIndexingEnabled !== true ||
    !getSiteUrl();
  const sitemap =
    !staging && env.sitemapEnabled && env.publicSiteUrl
      ? `\nSitemap: ${env.publicSiteUrl.replace(/\/+$/, "")}/sitemap.xml`
      : "";
  const body = staging
    ? `User-agent: *\nAllow: /\n`
    : `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nDisallow: /brochure/view/\nDisallow: /brochure/view-resource/\nDisallow: /dashboard\nDisallow: /login\nDisallow: /forgot-password\nDisallow: /reset-password\nDisallow: /unauthorized${sitemap}\n`;
  res.set("Content-Type", "text/plain; charset=utf-8");
  res.set("X-Robots-Tag", staging ? "noindex, nofollow" : "index, follow");
  res.set("Cache-Control", `public, max-age=${env.sitemapCacheSeconds}`);
  return res.status(200).send(body);
});

export default router;
