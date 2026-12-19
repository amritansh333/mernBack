import dotenv from "dotenv";

dotenv.config();

const getEnv = (key, fallback = "") => process.env[key] || fallback;

const toNumber = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

const toBoolean = (value, fallback = false) => {
  if (value === undefined) {
    return fallback;
  }

  return ["1", "true", "yes"].includes(value.toLowerCase());
};

const toList = (value) =>
  (value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const normalizePublicUrl = (value) => {
  const normalized = (value || "").trim().replace(/\/+$/, "");
  if (!normalized) return "";
  try {
    const url = new URL(normalized);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    ) {
      return "";
    }
    return `${url.protocol}//${url.host}${url.pathname === "/" ? "" : url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
};

const validateRequiredEnv = (required) => {
  const missing = required.filter((key) => !process.env[key]);

  if (missing.length) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`,
    );
  }
};

const nodeEnv = getEnv("NODE_ENV", "development");
const isProduction = nodeEnv === "production";

const required = [
  "MONGO_URI",
  ...(isProduction ? ["BROCHURE_JWT_SECRET"] : []),
];

const publicSiteUrl = normalizePublicUrl(getEnv("PUBLIC_SITE_URL"));
const configuredStagingMode = toBoolean(
  getEnv("SEO_STAGING_MODE"),
  !isProduction,
);
const configuredIndexingEnabled = toBoolean(
  getEnv("SEO_INDEXING_ENABLED"),
  false,
);
const effectiveIndexingEnabled =
  !configuredStagingMode && configuredIndexingEnabled && Boolean(publicSiteUrl);
const configuredSitemapEnabled = toBoolean(getEnv("SITEMAP_ENABLED"), false);
const effectiveSitemapEnabled =
  effectiveIndexingEnabled &&
  configuredSitemapEnabled &&
  Boolean(publicSiteUrl);

if (!configuredStagingMode && configuredIndexingEnabled && !publicSiteUrl) {
  throw new Error(
    "PUBLIC_SITE_URL must be a valid absolute HTTP/HTTPS URL when production SEO indexing is enabled",
  );
}

const corsOrigins = toList(
  getEnv("CORS_ORIGINS") || getEnv("FRONTEND_URL") || getEnv("CLIENT_URL"),
);

if (isProduction && corsOrigins.length === 0) {
  throw new Error(
    "CORS_ORIGINS, FRONTEND_URL, or CLIENT_URL must be set in production",
  );
}

validateRequiredEnv(required);

const env = Object.freeze({
  nodeEnv,
  isProduction,

  port: toNumber(getEnv("PORT"), 5000),

  mongoUri: getEnv("MONGO_URI"),

  baseUrl: getEnv("BASE_URL"),
  publicSiteUrl,
  seoIndexingEnabled: effectiveIndexingEnabled,
  seoStagingMode: configuredStagingMode || !effectiveIndexingEnabled,
  sitemapEnabled: effectiveSitemapEnabled,
  sitemapCacheSeconds: toNumber(getEnv("SITEMAP_CACHE_SECONDS"), 3600),
  siteName: getEnv("SITE_NAME", "Khanna Polyrib Pvt. Ltd."),

  corsOrigins,

  bodyLimit: getEnv("BODY_LIMIT", "1mb"),

  uploadsRoot: getEnv("UPLOADS_ROOT", ""),
  imageMaxBytes: toNumber(getEnv("IMAGE_MAX_BYTES"), 10 * 1024 * 1024),

  rateLimitWindowMs: toNumber(getEnv("RATE_LIMIT_WINDOW_MS"), 15 * 60 * 1000),

  rateLimitMax: toNumber(getEnv("RATE_LIMIT_MAX"), 300),

  quoteEnquiryRateLimit: toNumber(getEnv("QUOTE_ENQUIRY_RATE_LIMIT"), 5),
  drawingRequestRateLimit: toNumber(getEnv("DRAWING_REQUEST_RATE_LIMIT"), 5),
  formRateLimitWindowMs: toNumber(
    getEnv("FORM_RATE_LIMIT_WINDOW_MS"),
    15 * 60 * 1000,
  ),
  duplicateSubmissionWindowMs: toNumber(
    getEnv("DUPLICATE_SUBMISSION_WINDOW_MS"),
    60 * 1000,
  ),

  /* =========================
     BROCHURE AUTHENTICATION
  ========================= */

  brochureJwtSecret: getEnv("BROCHURE_JWT_SECRET"),

  brochureSessionCookieName: getEnv(
    "BROCHURE_SESSION_COOKIE_NAME",
    "brochure_session",
  ),

  brochureSessionMaxAgeMs: toNumber(
    getEnv("BROCHURE_SESSION_MAX_AGE_MS"),
    24 * 60 * 60 * 1000,
  ),

  brochureOtpExpiryMinutes: toNumber(getEnv("BROCHURE_OTP_EXPIRY_MINUTES"), 5),

  brochureOtpMaxAttempts: toNumber(getEnv("BROCHURE_OTP_MAX_ATTEMPTS"), 5),

  /* =========================
     BULK9 OTP CONFIGURATION
  ========================= */

  bulk9ApiKey: getEnv("BULK9_API_KEY"),

  bulk9OtpId: getEnv("BULK9_OTP_ID"),

  bulk9OtpExpiryMinutes: toNumber(getEnv("BULK9_OTP_EXPIRY_MINUTES"), 30),

  bulk9OtpLength: toNumber(getEnv("BULK9_OTP_LENGTH"), 6),

  /* =========================
     SERVER CONFIGURATION
  ========================= */

  trustProxy: toNumber(getEnv("TRUST_PROXY"), 1),

  logLevel: getEnv("LOG_LEVEL", isProduction ? "info" : "debug"),

  logRequests: toBoolean(getEnv("LOG_REQUESTS"), true),

  otpLogging: toBoolean(getEnv("OTP_LOGGING"), !isProduction),

  logToDb: toBoolean(getEnv("LOG_TO_DB"), false),

  /* =========================
     PRIVATE DRAWING STORAGE
  ========================= */
  privateStorageFolder: getEnv(
    "PRIVATE_STORAGE_FOLDER",
    "polyrib/private/drawings",
  ),
  privateDownloadExpirySeconds: toNumber(
    getEnv("PRIVATE_DOWNLOAD_EXPIRY_SECONDS"),
    300,
  ),
  cloudinaryUploadTimeoutMs: toNumber(
    getEnv("CLOUDINARY_UPLOAD_TIMEOUT_MS"),
    60000,
  ),
});

export default env;
