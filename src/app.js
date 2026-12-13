import express from "express";
import path from "path";
import { fileURLToPath } from "url";

import env from "./config/env.js";
import corsMiddleware from "./config/cors.js";
import { requestLogger } from "./config/logger.js";
import {
  apiRateLimiter,
  compressionMiddleware,
  helmetMiddleware,
  hppMiddleware,
  mongoSanitizeMiddleware,
} from "./config/security.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import catalogRoutes from "./routes/catalogRequestRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import subCategoryRoutes from "./routes/subCategoryRoutes.js";
import brandRoutes from "./routes/brandRoutes.js";
import productFilterRoutes from "./routes/productFilterRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import brochureAccessRoutes from "./modules/brochure/routes/brochureRoutes.js";
import machineComponentRoutes from "./modules/machineComponents/routes/machineComponentRoutes.js";
import semiFinishedRoutes from "./modules/semiFinished/routes/semiFinishedRoutes.js";
import industryRoutes from "./routes/industryRoutes.js";
import materialRoutes from "./routes/materialRoutes.js";
import blogRoutes from "./modules/blog/routes.js";
import newsEventsRoutes from "./modules/newsEvents/routes.js";
import manufacturingCapabilityRoutes from "./routes/manufacturingCapabilityRoutes.js";
import seoRoutes from "./routes/seoRoutes.js";

import enquiryRoutes from "./modules/enquiries/routes/enquiryRoutes.js";
import drawingRequestRoutes from "./modules/drawingRequests/routes/drawingRequestRoutes.js";

// Admin routes
import adminModule from "./modules/admin/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.get("/favicon.ico", (req, res) => res.sendStatus(204));

app.set("trust proxy", env.trustProxy);

if (env.logRequests) {
  app.use(requestLogger);
}

app.use(helmetMiddleware);
app.use(compressionMiddleware);
app.use(corsMiddleware);

app.use(express.json({ limit: env.bodyLimit }));
app.use((req, res, next) => {
  // Simple cookie parser (avoid extra dependency install)
  req.cookies = {};
  const raw = req.headers && req.headers.cookie;
  if (raw) {
    raw.split(";").forEach((pair) => {
      const idx = pair.indexOf("=");
      if (idx > -1) {
        const key = pair.slice(0, idx).trim();
        const val = decodeURIComponent(pair.slice(idx + 1).trim());
        req.cookies[key] = val;
      }
    });
  }
  next();
});
app.use(mongoSanitizeMiddleware);
app.use(hppMiddleware);

app.use(
  "/uploads/brands",
  express.static(path.join(__dirname, "../public/uploads/brands")),
);

app.use(
  "/uploads/products",
  express.static(path.join(__dirname, "../public/uploads/products")),
);

app.use(
  "/uploads/subcategories",
  express.static(path.join(__dirname, "../public/uploads/subcategories")),
);

app.use(
  "/uploads/industries",
  express.static(path.join(__dirname, "../public/uploads/industries")),
);

app.use(
  "/uploads/blogs",
  express.static(path.join(__dirname, "../public/uploads/blogs")),
);

app.use(
  "/uploads/events",
  express.static(path.join(__dirname, "../public/uploads/events")),
);
app.use("/uploads", express.static(path.join(__dirname, "../public/uploads")));

app.use("/uploads/drawings", (req, res) => {
  res
    .status(404)
    .json({ success: false, message: "Private drawing storage is not public" });
});

app.use(
  "/catalogs",
  express.static(path.join(__dirname, "../public/catalogs")),
);

app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

app.use("/api", apiRateLimiter);
app.use("/api/categories", categoryRoutes);
app.use("/api/subcategories", subCategoryRoutes);
app.use("/api/brands", brandRoutes);
app.use("/api/products", productFilterRoutes);
app.use("/api/products", productRoutes);
app.use("/api/brochure", brochureAccessRoutes);
app.use("/api/semi-finished", semiFinishedRoutes);
app.use("/api/machine-components", machineComponentRoutes);
app.use("/api/industries", industryRoutes);
app.use("/api/materials", materialRoutes);
app.use("/api/blog", blogRoutes);
app.use("/api/manufacturing-capabilities", manufacturingCapabilityRoutes);
app.use("/api/seo", seoRoutes);

// News & Events public endpoints
// Mount the same module under /api/news and /api/events and set a default type via small middleware
app.use(
  "/api/news",
  (req, res, next) => {
    req.query = { ...req.query, type: "News" };
    next();
  },
  newsEventsRoutes,
);
app.use(
  "/api/events",
  (req, res, next) => {
    req.query = { ...req.query, type: "Event" };
    next();
  },
  newsEventsRoutes,
);

// Also expose a combined endpoint if callers prefer: /api/news-events
app.use("/api/news-events", newsEventsRoutes);

app.use("/api/enquiries", enquiryRoutes);
app.use("/api/drawing-requests", drawingRequestRoutes);
app.use("/api/catalogrequests", catalogRoutes);

// Admin APIs (do not interfere with public routes)
app.use("/api/admin", adminModule);

app.use(notFound);
app.use(errorHandler);

export default app;
