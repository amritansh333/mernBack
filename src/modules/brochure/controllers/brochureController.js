import env from "../../../config/env.js";
import Product from "../../../models/Product.js";
import { getAuthenticatedAssetUrl } from "../../../services/cloudinary/cloudinaryDeliveryService.js";
import Lead from "../models/Lead.js";
import OtpSession from "../models/OtpSession.js";
import { createBrochureJwt, generateSessionId } from "../services/brochureService.js";
import { validateBrochureSession } from "../middleware/requireBrochureSession.js";
import {
  validateDownloadParams,
  validateRequestOtpBody,
  validateResendOtpBody,
  validateVerifyOtpBody,
} from "../validators/requestOtpValidator.js";

const MAX_RESEND_REQUESTS = 3;
const RESEND_WINDOW_MINUTES = 15;
const BULK9_BASE_URL = "https://bulk9.com/dev/otp";
const BULK9_OTP_LENGTH = 6;


const getOtpExpiresAt = () =>
  new Date(Date.now() + env.brochureOtpExpiryMinutes * 60 * 1000);
const getSessionExpiresAt = () => new Date(Date.now() + env.brochureSessionMaxAgeMs);

const normalizeIndianMobile = (mobile) => {
  const digits = String(mobile || "").replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return null;
};

const bulk9Request = async (endpoint, body) => {
  if (!env.bulk9ApiKey || !env.bulk9OtpId) {
    const error = new Error("Bulk9 OTP configuration is missing");
    error.status = 503;
    throw error;
  }

  const response = await fetch(`${BULK9_BASE_URL}/${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: env.bulk9ApiKey,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });

  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok || payload?.return === false) {
    const error = new Error(payload?.message || `Bulk9 ${endpoint} request failed`);
    error.status = response.status || payload?.status_code || 502;
    error.bulk9Code = payload?.status_code;
    throw error;
  }

  return payload || {};
};

const sendBulk9Otp = (mobile) =>
  bulk9Request("send", {
    mobile,
    otp_id: env.bulk9OtpId,
    otp_expiry: env.brochureOtpExpiryMinutes,
    otp_length: BULK9_OTP_LENGTH,
  });

const verifyBulk9Otp = (mobile, otp) =>
  bulk9Request("verify", { mobile, otp });

const resendBulk9Otp = (mobile) => bulk9Request("resend", { mobile });

const deleteExpiredSessions = () => {
  const now = new Date();
  return OtpSession.deleteMany({
    $or: [
      { cleanupAt: { $lte: now } },
      { verified: false, expiresAt: { $lte: now } },
      { verified: true, cleanupAt: { $exists: false }, expiresAt: { $lte: now } },
    ],
  });
};

const setBrochureSessionCookie = (res, jwt) => {
  res.cookie(env.brochureSessionCookieName, jwt, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.isProduction ? "none" : "lax",
    path: "/",
    maxAge: env.brochureSessionMaxAgeMs,
  });
};

const findLatestSessionByMobileNumber = async (mobileNumber) => {
  const leads = await Lead.find({ mobileNumber }).select("_id").lean();
  if (!leads.length) return null;
  return OtpSession.findOne({ leadId: { $in: leads.map((lead) => lead._id) } })
    .sort({ createdAt: -1 })
    .populate("leadId");
};

const getResendState = (session) => {
  const now = new Date();
  const started = session.resendWindowStartedAt;
  const expires = started
    ? new Date(started.getTime() + RESEND_WINDOW_MINUTES * 60 * 1000)
    : null;
  if (!started || expires <= now) {
    return { resendCount: 1, resendWindowStartedAt: now };
  }
  return { resendCount: session.resendCount + 1, resendWindowStartedAt: started };
};

const safeBulk9Error = (error) => {
  // Do not expose API credentials, request headers, or raw provider payloads.
  if (error?.status === 401) return "OTP service authorization failed. Please contact support.";
  if (error?.status === 400) return error.message || "OTP request could not be processed.";
  if (error?.status === 404) return error.message || "OTP request was not found or has expired.";
  if (error?.name === "TimeoutError" || error?.name === "AbortError") {
    return "OTP service timed out. Please try again.";
  }
  return "OTP service is temporarily unavailable. Please try again shortly.";
};

export const requestOtp = async (req, res) => {
  await deleteExpiredSessions();
  const { data, error } = validateRequestOtpBody(req.body);
  if (error) return res.status(400).json({ success: false, message: error.message, field: error.field });

  const mobile = normalizeIndianMobile(data.mobileNumber);
  if (!mobile) {
    return res.status(400).json({ success: false, message: "Please enter a valid 10-digit Indian mobile number", field: "mobileNumber" });
  }
  data.mobileNumber = mobile;

  const lead = await Lead.findOneAndUpdate(
    { email: data.email, mobileNumber: data.mobileNumber, productId: data.productId },
    { ...data, status: "otp_requested" },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );

  try {
    const bulk9Response = await sendBulk9Otp(mobile);
    const expiresAt = getOtpExpiresAt();

    await OtpSession.deleteMany({ leadId: lead._id, verified: false });
    await OtpSession.create({
      leadId: lead._id,
      otpProvider: "bulk9",
      bulk9RequestId: bulk9Response.request_id || "",
      expiresAt,
      attempts: 0,
      verified: false,
      cleanupAt: expiresAt,
      resendCount: 0,
      resendWindowStartedAt: null,
    });

    return res.status(201).json({
      success: true,
      message: "OTP sent successfully. Please check your SMS.",
      expiresAt,
    });
  } catch (providerError) {
    console.error("Bulk9 send OTP error:", providerError?.status || providerError?.name || "unknown");
    return res.status(providerError.status === 503 ? 503 : 502).json({ success: false, message: safeBulk9Error(providerError) });
  }
};

export const verifyOtp = async (req, res) => {
  const { data, error } = validateVerifyOtpBody(req.body);
  if (error) return res.status(400).json({ success: false, message: error.message, field: error.field });

  const mobile = normalizeIndianMobile(data.mobileNumber);
  if (!mobile) return res.status(400).json({ success: false, message: "Please enter a valid mobile number", field: "mobileNumber" });

  const session = await findLatestSessionByMobileNumber(mobile);
  if (!session) return res.status(404).json({ success: false, message: "OTP session not found" });
  if (session.expiresAt <= new Date()) {
    await OtpSession.deleteOne({ _id: session._id });
    return res.status(401).json({ success: false, message: "OTP session expired" });
  }
  if (session.verified) return res.status(403).json({ success: false, message: "OTP session already verified" });
  if (session.attempts >= env.brochureOtpMaxAttempts) {
    return res.status(429).json({ success: false, message: "Maximum OTP attempts exceeded" });
  }

  try {
    await verifyBulk9Otp(mobile, data.otp);
  } catch (providerError) {
    session.attempts += 1;
    await session.save();
    const status = providerError.status === 404 ? 404 : providerError.status === 400 ? 401 : 502;
    console.error("Bulk9 verify OTP error:", providerError?.status || providerError?.name || "unknown");
    return res.status(status).json({ success: false, message: safeBulk9Error(providerError) });
  }

  const verifiedAt = new Date();
  const sessionId = generateSessionId();
  const sessionExpiresAt = getSessionExpiresAt();
  const jwt = createBrochureJwt({ leadId: session.leadId._id, sessionId, expiresAt: sessionExpiresAt });

  session.verified = true;
  session.verifiedAt = verifiedAt;
  session.sessionId = sessionId;
  session.sessionExpiresAt = sessionExpiresAt;
  session.cleanupAt = sessionExpiresAt;
  session.lastVerificationIp = req.ip || "";
  session.lastVerificationUserAgent = req.get("User-Agent") || "";
  await session.save();

  await Lead.updateOne({ _id: session.leadId._id }, { status: "otp_verified", verifiedAt });
  setBrochureSessionCookie(res, jwt);
  return res.status(200).json({ success: true, message: "Verification successful" });
};

export const resendOtp = async (req, res) => {
  const { data, error } = validateResendOtpBody(req.body);
  if (error) return res.status(400).json({ success: false, message: error.message, field: error.field });

  const mobile = normalizeIndianMobile(data.mobileNumber);
  if (!mobile) return res.status(400).json({ success: false, message: "Please enter a valid mobile number", field: "mobileNumber" });

  const session = await findLatestSessionByMobileNumber(mobile);
  if (!session) return res.status(404).json({ success: false, message: "OTP session not found" });
  if (session.expiresAt <= new Date()) {
    await OtpSession.deleteOne({ _id: session._id });
    return res.status(401).json({ success: false, message: "OTP session expired" });
  }
  if (session.verified) return res.status(403).json({ success: false, message: "OTP session already verified" });

  const resendState = getResendState(session);
  if (resendState.resendCount > MAX_RESEND_REQUESTS) {
    return res.status(429).json({ success: false, message: "Maximum resend requests exceeded" });
  }

  try {
    const response = await resendBulk9Otp(mobile);
    session.resendCount = resendState.resendCount;
    session.resendWindowStartedAt = resendState.resendWindowStartedAt;
    session.bulk9RequestId = response.request_id || session.bulk9RequestId;
    session.attempts = 0;
    // Bulk9 resends the same OTP. Keep the existing expiration to avoid
    // extending the local OTP validity beyond the provider's own OTP window.
    await session.save();
    return res.status(200).json({ success: true, message: "OTP resent successfully", expiresAt: session.expiresAt });
  } catch (providerError) {
    console.error("Bulk9 resend OTP error:", providerError?.status || providerError?.name || "unknown");
    const status = providerError.status === 400 || providerError.status === 404 ? providerError.status : 502;
    return res.status(status).json({ success: false, message: safeBulk9Error(providerError) });
  }
};

export const checkBrochureSession = async (req, res) => {
  const session = await validateBrochureSession(req, res);
  if (!session.authenticated) return res.status(401).json({ authenticated: false });
  return res.status(200).json({ authenticated: true });
};

export const downloadBrochure = async (req, res) => {
  const { data, error } = validateDownloadParams(req.params);
  if (error) return res.status(400).json({ success: false, message: error.message, field: error.field });

  const lead = req.brochureLead;
  const downloadedAt = new Date();
  const product = await Product.findOne({ slug: data.productSlug }).select("_id slug name brochure").lean();
  if (!product) return res.status(404).json({ success: false, message: "Product not found" });

  const brochure = product.brochure;
  if (!brochure) return res.status(404).json({ success: false, message: "Product brochure not found" });
  if (brochure.provider !== "cloudinary") return res.status(400).json({ success: false, message: "Product brochure provider is invalid" });
  const publicId = typeof brochure.publicId === "string" ? brochure.publicId.trim() : "";
  if (!publicId) return res.status(400).json({ success: false, message: "Product brochure publicId is missing" });
  if (brochure.resourceType !== "raw") return res.status(400).json({ success: false, message: "Product brochure resourceType is invalid" });
  if (brochure.deliveryType !== "authenticated") return res.status(400).json({ success: false, message: "Product brochure deliveryType is invalid" });

  let downloadUrl;
  try {
    downloadUrl = getAuthenticatedAssetUrl({ publicId, resourceType: brochure.resourceType, expiresInSeconds: 300 });
  } catch {
    return res.status(500).json({ success: false, message: "Brochure download is unavailable" });
  }

  lead.downloadCount += 1;
  lead.status = "download_authorized";
  lead.lastDownloadedAt = downloadedAt;
  lead.downloadHistory.push({
    productId: String(product._id),
    productSlug: product.slug,
    productName: product.name,
    downloadedAt,
    sessionId: req.brochureSessionId,
    ip: req.ip || "",
    userAgent: req.get("User-Agent") || "",
  });
  await lead.save();

  return res.status(200).json({ success: true, message: "Authorized", productSlug: data.productSlug, downloadAuthorized: true, downloadUrl });
};
