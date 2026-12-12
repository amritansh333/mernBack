import env from "../../../config/env.js";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { randomUUID } from "node:crypto";
import Product from "../../../models/Product.js";
import Brochure from "../../brochures/models/Brochure.js";
import { getAuthenticatedAssetUrl } from "../../../services/cloudinary/cloudinaryDeliveryService.js";
import Lead from "../models/Lead.js";
import OtpSession from "../models/OtpSession.js";
import {
  createBrochureJwt,
  generateSessionId,
  generateSubmissionId,
} from "../services/brochureService.js";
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
const TRACKING_RETRY_ATTEMPTS = 3;
const TRACKING_RETRY_DELAY_MS = 150;

const getOtpExpiresAt = () =>
  new Date(Date.now() + env.brochureOtpExpiryMinutes * 60 * 1000);
const getSessionExpiresAt = () =>
  new Date(Date.now() + env.brochureSessionMaxAgeMs);

const retryMongoOperation = async (operation, context) => {
  let lastError;
  for (let attempt = 1; attempt <= TRACKING_RETRY_ATTEMPTS; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      console.error("Brochure download persistence retry failed", {
        ...context,
        attempt,
        maxAttempts: TRACKING_RETRY_ATTEMPTS,
        error: error?.message || "unknown",
      });
      if (attempt < TRACKING_RETRY_ATTEMPTS) {
        await new Promise((resolve) =>
          setTimeout(resolve, TRACKING_RETRY_DELAY_MS * attempt),
        );
      }
    }
  }
  throw lastError;
};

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
    const error = new Error(
      payload?.message || `Bulk9 ${endpoint} request failed`,
    );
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

const verifyBulk9Otp = (mobile, otp) => bulk9Request("verify", { mobile, otp });

const resendBulk9Otp = (mobile) => bulk9Request("resend", { mobile });

const deleteExpiredSessions = () => {
  const now = new Date();
  return OtpSession.deleteMany({
    $or: [
      { cleanupAt: { $lte: now } },
      { verified: false, expiresAt: { $lte: now } },
      {
        verified: true,
        cleanupAt: { $exists: false },
        expiresAt: { $lte: now },
      },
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

const findOtpSessionByRequest = async ({ otpSessionId, mobileNumber }) => {
  if (otpSessionId) {
    const session = await OtpSession.findById(otpSessionId).populate("leadId");
    if (
      session?.leadId?.mobileNumber &&
      normalizeIndianMobile(session.leadId.mobileNumber) === mobileNumber
    ) {
      return session;
    }
    return null;
  }

  // Backward compatibility for older clients that only send a mobile number.
  return findLatestSessionByMobileNumber(mobileNumber);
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
  return {
    resendCount: session.resendCount + 1,
    resendWindowStartedAt: started,
  };
};

const safeBulk9Error = (error) => {
  // Do not expose API credentials, request headers, or raw provider payloads.
  if (error?.status === 401)
    return "OTP service authorization failed. Please contact support.";
  if (error?.status === 400)
    return error.message || "OTP request could not be processed.";
  if (error?.status === 404)
    return error.message || "OTP request was not found or has expired.";
  if (error?.name === "TimeoutError" || error?.name === "AbortError") {
    return "OTP service timed out. Please try again.";
  }
  return "OTP service is temporarily unavailable. Please try again shortly.";
};

export const requestOtp = async (req, res) => {
  await deleteExpiredSessions();
  const { data, error } = validateRequestOtpBody(req.body);
  if (error)
    return res
      .status(400)
      .json({ success: false, message: error.message, field: error.field });

  const mobile = normalizeIndianMobile(data.mobileNumber);
  if (!mobile) {
    return res.status(400).json({
      success: false,
      message: "Please enter a valid 10-digit Indian mobile number",
      field: "mobileNumber",
    });
  }
  data.mobileNumber = mobile;

  const lead = await Lead.create({
    submissionId: generateSubmissionId(),
    ...data,
    companyName: data.companyName || "Not provided",
    status: "otp_requested",
  });

  try {
    const bulk9Response = await sendBulk9Otp(mobile);
    const expiresAt = getOtpExpiresAt();

    await OtpSession.deleteMany({ leadId: lead._id, verified: false });
    const otpSession = await OtpSession.create({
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
      otpSessionId: String(otpSession._id),
      submissionId: lead.submissionId,
    });
  } catch (providerError) {
    console.error(
      "Bulk9 send OTP error:",
      providerError?.status || providerError?.name || "unknown",
    );
    return res
      .status(providerError.status === 503 ? 503 : 502)
      .json({ success: false, message: safeBulk9Error(providerError) });
  }
};

export const verifyOtp = async (req, res) => {
  const { data, error } = validateVerifyOtpBody(req.body);
  if (error)
    return res
      .status(400)
      .json({ success: false, message: error.message, field: error.field });

  const mobile = normalizeIndianMobile(data.mobileNumber);
  if (!mobile)
    return res.status(400).json({
      success: false,
      message: "Please enter a valid mobile number",
      field: "mobileNumber",
    });

  const session = await findOtpSessionByRequest({
    otpSessionId: data.otpSessionId,
    mobileNumber: mobile,
  });
  if (!session)
    return res
      .status(404)
      .json({ success: false, message: "OTP session not found" });
  if (session.expiresAt <= new Date()) {
    await OtpSession.deleteOne({ _id: session._id });
    return res
      .status(401)
      .json({ success: false, message: "OTP session expired" });
  }
  if (session.verified)
    return res
      .status(403)
      .json({ success: false, message: "OTP session already verified" });
  if (session.attempts >= env.brochureOtpMaxAttempts) {
    return res
      .status(429)
      .json({ success: false, message: "Maximum OTP attempts exceeded" });
  }

  try {
    await verifyBulk9Otp(mobile, data.otp);
  } catch (providerError) {
    session.attempts += 1;
    await session.save();
    const status =
      providerError.status === 404
        ? 404
        : providerError.status === 400
          ? 401
          : 502;
    console.error(
      "Bulk9 verify OTP error:",
      providerError?.status || providerError?.name || "unknown",
    );
    return res
      .status(status)
      .json({ success: false, message: safeBulk9Error(providerError) });
  }

  const verifiedAt = new Date();
  const sessionId = generateSessionId();
  const sessionExpiresAt = getSessionExpiresAt();
  const jwt = createBrochureJwt({
    leadId: session.leadId._id,
    sessionId,
    expiresAt: sessionExpiresAt,
  });

  session.verified = true;
  session.verifiedAt = verifiedAt;
  session.sessionId = sessionId;
  session.sessionExpiresAt = sessionExpiresAt;
  session.cleanupAt = sessionExpiresAt;
  session.lastVerificationIp = req.ip || "";
  session.lastVerificationUserAgent = req.get("User-Agent") || "";
  await session.save();

  await Lead.updateOne(
    { _id: session.leadId._id },
    { status: "otp_verified", verifiedAt },
  );
  setBrochureSessionCookie(res, jwt);
  return res
    .status(200)
    .json({ success: true, message: "Verification successful" });
};

export const resendOtp = async (req, res) => {
  const { data, error } = validateResendOtpBody(req.body);
  if (error)
    return res
      .status(400)
      .json({ success: false, message: error.message, field: error.field });

  const mobile = normalizeIndianMobile(data.mobileNumber);
  if (!mobile)
    return res.status(400).json({
      success: false,
      message: "Please enter a valid mobile number",
      field: "mobileNumber",
    });

  const session = await findOtpSessionByRequest({
    otpSessionId: data.otpSessionId,
    mobileNumber: mobile,
  });
  if (!session)
    return res
      .status(404)
      .json({ success: false, message: "OTP session not found" });
  if (session.expiresAt <= new Date()) {
    await OtpSession.deleteOne({ _id: session._id });
    return res
      .status(401)
      .json({ success: false, message: "OTP session expired" });
  }
  if (session.verified)
    return res
      .status(403)
      .json({ success: false, message: "OTP session already verified" });

  const resendState = getResendState(session);
  if (resendState.resendCount > MAX_RESEND_REQUESTS) {
    return res
      .status(429)
      .json({ success: false, message: "Maximum resend requests exceeded" });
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
    return res.status(200).json({
      success: true,
      message: "OTP resent successfully",
      expiresAt: session.expiresAt,
    });
  } catch (providerError) {
    console.error(
      "Bulk9 resend OTP error:",
      providerError?.status || providerError?.name || "unknown",
    );
    const status =
      providerError.status === 400 || providerError.status === 404
        ? providerError.status
        : 502;
    return res
      .status(status)
      .json({ success: false, message: safeBulk9Error(providerError) });
  }
};

export const checkBrochureSession = async (req, res) => {
  const session = await validateBrochureSession(req, res);
  if (!session.authenticated)
    return res.status(401).json({ authenticated: false });
  return res.status(200).json({
    authenticated: true,
    leadId: String(session.lead._id),
    submissionId: session.lead.submissionId || null,
    productSlug: session.lead.productSlug,
    sourceType: session.lead.sourceType || "product",
    sourcePage: session.lead.sourcePage || "",
    brochureId: session.lead.brochureId || null,
    brochureSlug: session.lead.brochureSlug || null,
    brochureName: session.lead.brochureName || null,
  });
};

const getAuthorizedBrochureBySlug = async (brochureSlug) => {
  const slug = String(brochureSlug || "")
    .trim()
    .toLowerCase();
  if (!slug) return { status: 400, message: "Brochure slug is required" };
  const brochure = await Brochure.findOne({ slug }).lean();
  if (!brochure) return { status: 404, message: "Brochure not found" };
  if (!brochure.isActive)
    return { status: 404, message: "Brochure is inactive" };
  if (
    brochure.provider !== "cloudinary" ||
    brochure.resourceType !== "raw" ||
    brochure.deliveryType !== "authenticated" ||
    !brochure.publicId
  ) {
    return { status: 400, message: "Brochure configuration is invalid" };
  }
  return {
    brochure: {
      id: String(brochure._id),
      slug: brochure.slug,
      name: brochure.name,
    },
    publicId: brochure.publicId,
  };
};

export const viewBrochureBySlug = async (req, res) => {
  const authorized = await getAuthorizedBrochureBySlug(req.params.brochureSlug);
  if (authorized.status) {
    return res
      .status(authorized.status)
      .json({ success: false, message: authorized.message });
  }
  let signedUrl;
  try {
    signedUrl = getAuthenticatedAssetUrl({
      publicId: authorized.publicId,
      resourceType: "raw",
      expiresInSeconds: 300,
    });
  } catch {
    return res
      .status(500)
      .json({ success: false, message: "Brochure viewing is unavailable" });
  }
  const controller = new AbortController();
  let upstream;
  try {
    upstream = await fetch(signedUrl, {
      method: "GET",
      signal: controller.signal,
      redirect: "follow",
      headers: req.get("Range") ? { Range: req.get("Range") } : {},
    });
  } catch {
    return res
      .status(502)
      .json({ success: false, message: "Brochure viewing is unavailable" });
  }
  if (!upstream.ok) {
    return res.status(upstream.status === 404 ? 404 : 502).json({
      success: false,
      message:
        upstream.status === 404
          ? "Brochure file not found"
          : "Brochure viewing is unavailable",
    });
  }
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${authorized.brochure.slug}-brochure.pdf"`,
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Accept-Ranges", "bytes");
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) res.setHeader("Content-Length", contentLength);
  if (upstream.status === 206) {
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) res.setHeader("Content-Range", contentRange);
    res.status(206);
  }
  return Readable.fromWeb(upstream.body).pipe(res);
};

const getAuthorizedBrochureProduct = async (productSlug) => {
  const product = await Product.findOne({ slug: productSlug })
    .select("_id slug name brochureId")
    .lean();

  if (!product) {
    return { status: 404, message: "Product not found" };
  }

  if (!product.brochureId) {
    return { status: 404, message: "Product brochure not found" };
  }
  const brochure = await Brochure.findById(product.brochureId).lean();
  if (!brochure) {
    return { status: 404, message: "Product brochure not found" };
  }
  if (!brochure.isActive) {
    return { status: 404, message: "Product brochure is inactive" };
  }
  if (
    brochure.provider !== "cloudinary" ||
    brochure.resourceType !== "raw" ||
    brochure.deliveryType !== "authenticated"
  ) {
    return {
      status: 400,
      message: "Product brochure configuration is invalid",
    };
  }

  const publicId =
    typeof brochure.publicId === "string" ? brochure.publicId.trim() : "";
  if (!publicId) {
    return { status: 400, message: "Product brochure publicId is missing" };
  }

  return {
    product,
    publicId,
    brochure: {
      id: String(brochure._id),
      slug: brochure.slug,
    },
  };
};

const parseRangeHeader = (rangeHeader, totalLength) => {
  if (!rangeHeader || !/^bytes=\d*-\d*(,\d*-\d*)*$/.test(rangeHeader)) {
    return null;
  }

  const firstRange = rangeHeader.slice(6).split(",")[0].trim();
  const separator = firstRange.indexOf("-");
  const startText = firstRange.slice(0, separator);
  const endText = firstRange.slice(separator + 1);
  let start;
  let end;

  if (startText) {
    start = Number(startText);
    end = endText ? Number(endText) : totalLength - 1;
  } else {
    const suffixLength = Number(endText);
    if (!suffixLength) return null;
    start = Math.max(totalLength - suffixLength, 0);
    end = totalLength - 1;
  }

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end < start ||
    start >= totalLength
  ) {
    return null;
  }

  return { start, end: Math.min(end, totalLength - 1) };
};

const PDF_STREAM_TIMEOUT_MS = 120000;

const createPdfStreamTimeout = (controller, timeoutMs) => {
  const timeout = setTimeout(() => {
    const error = new Error("PDF upstream stream timed out");
    error.name = "TimeoutError";
    controller.abort(error);
  }, timeoutMs);

  timeout.unref?.();

  return () => clearTimeout(timeout);
};

const createPdfResponseHeaders = (res, filename) => {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "private, no-store");
};

const streamPdfResponse = async ({ req, res, upstream, controller }) => {
  if (!upstream.body) {
    throw new Error("Cloudinary returned an empty PDF stream");
  }

  const source = Readable.fromWeb(upstream.body);

  let clientDisconnected = false;

  const handleClientDisconnect = () => {
    if (res.writableFinished) return;

    clientDisconnected = true;

    if (!controller.signal.aborted) {
      controller.abort(new Error("Client disconnected"));
    }

    source.destroy();
  };

  res.once("close", handleClientDisconnect);

  try {
    await pipeline(source, res, {
      signal: controller.signal,
    });
  } catch (error) {
    if (clientDisconnected || res.destroyed) {
      return;
    }

    throw error;
  } finally {
    res.removeListener("close", handleClientDisconnect);
  }
};

export const viewBrochure = async (req, res) => {
  const { data, error } = validateDownloadParams(req.params);

  if (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  const authorized = await getAuthorizedBrochureProduct(data.productSlug);

  if (authorized.status) {
    return res.status(authorized.status).json({
      success: false,
      message: authorized.message,
    });
  }

  let signedUrl;

  try {
    signedUrl = getAuthenticatedAssetUrl({
      publicId: authorized.publicId,
      resourceType: "raw",
      expiresInSeconds: 300,
    });
  } catch (error) {
    console.error("Brochure signed URL generation failed", {
      productSlug: data.productSlug,
      error: error?.message || "unknown",
    });

    return res.status(500).json({
      success: false,
      message: "Brochure viewing is unavailable",
    });
  }

  const filename = `${String(authorized.product.slug).replace(
    /[^a-z0-9_-]/gi,
    "-",
  )}.pdf`;

  createPdfResponseHeaders(res, filename);

  const rangeHeader = req.get("Range");

  const upstreamHeaders = {
    Accept: "application/pdf",
  };

  if (rangeHeader) {
    upstreamHeaders.Range = rangeHeader;
  }

  const controller = new AbortController();

  const clearTimeout = createPdfStreamTimeout(
    controller,
    PDF_STREAM_TIMEOUT_MS,
  );

  let upstream;

  try {
    upstream = await fetch(signedUrl, {
      method: "GET",
      headers: upstreamHeaders,
      signal: controller.signal,
      redirect: "follow",
    });
  } catch (error) {
    clearTimeout();

    if (res.destroyed) return;

    console.error("Cloudinary brochure request failed", {
      productSlug: data.productSlug,
      error: error?.message || "unknown",
      errorName: error?.name,
    });

    return res.status(error?.name === "TimeoutError" ? 504 : 502).json({
      success: false,
      message:
        error?.name === "TimeoutError"
          ? "Brochure service timed out. Please try again."
          : "Brochure service is temporarily unavailable",
    });
  }

  if (upstream.status === 416) {
    clearTimeout();

    const contentRange = upstream.headers.get("content-range");

    if (contentRange) {
      res.setHeader("Content-Range", contentRange);
    }

    return res.status(416).end();
  }

  if (!upstream.ok) {
    clearTimeout();

    console.error("Cloudinary brochure response error", {
      productSlug: data.productSlug,
      status: upstream.status,
    });

    return res.status(upstream.status === 404 ? 404 : 502).json({
      success: false,
      message:
        upstream.status === 404
          ? "Brochure file not found"
          : "Brochure viewing is unavailable",
    });
  }

  /*
   * Preserve upstream partial-content responses.
   */
  if (upstream.status === 206) {
    const contentRange = upstream.headers.get("content-range");

    const contentLength = upstream.headers.get("content-length");

    if (!contentRange) {
      clearTimeout();

      await upstream.body?.cancel().catch(() => {});

      return res.status(502).json({
        success: false,
        message: "Invalid partial PDF response",
      });
    }

    res.setHeader("Content-Range", contentRange);

    if (contentLength) {
      res.setHeader("Content-Length", contentLength);
    }

    res.status(206);
  } else {
    /*
     * Cloudinary may ignore a Range request and return 200.
     * In that case, stream the complete PDF instead of
     * buffering it in memory and manually slicing it.
     */
    const contentLength = upstream.headers.get("content-length");

    if (contentLength) {
      res.setHeader("Content-Length", contentLength);
    }

    res.status(200);
  }

  try {
    await streamPdfResponse({
      req,
      res,
      upstream,
      controller,
    });
  } catch (streamError) {
    console.error("Brochure PDF streaming failed", {
      productSlug: data.productSlug,
      error: streamError?.message || "unknown",
      errorName: streamError?.name,
      headersSent: res.headersSent,
      destroyed: res.destroyed,
    });

    if (!res.destroyed) {
      if (!res.headersSent) {
        res.status(502).json({
          success: false,
          message: "Brochure streaming failed",
        });
      } else {
        res.destroy(streamError);
      }
    }
  } finally {
    clearTimeout();

    if (!controller.signal.aborted) {
      controller.abort();
    }
  }
};

export const trackBrochureViewBySlug = async (req, res) => {
  const authorized = await getAuthorizedBrochureBySlug(req.params.brochureSlug);
  if (authorized.status) {
    return res
      .status(authorized.status)
      .json({ success: false, message: authorized.message });
  }
  const eventId =
    (typeof req.body?.eventId === "string" && req.body.eventId.trim()) ||
    req.get("X-Brochure-Event-Id")?.trim() ||
    randomUUID();
  if (eventId.length > 128) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid view event ID" });
  }
  const viewedAt = new Date();
  const lead = req.brochureLead;
  const updated = await Lead.updateOne(
    { _id: lead._id, "viewHistory.eventId": { $ne: eventId } },
    {
      $inc: { viewCount: 1 },
      $set: { lastViewedAt: viewedAt },
      $push: {
        viewHistory: {
          eventId,
          brochureId: authorized.brochure.id,
          brochureSlug: authorized.brochure.slug,
          brochureName: authorized.brochure.name,
          productId: "",
          productSlug: "",
          productName: "",
          viewedAt,
          sessionId: req.brochureSessionId,
          ip: req.ip || "",
          userAgent: req.get("User-Agent") || "",
        },
      },
    },
    { runValidators: true },
  );
  return res.status(200).json({
    success: true,
    recorded: updated.modifiedCount === 1,
    eventId,
  });
};

export const downloadBrochureBySlug = async (req, res) => {
  const authorized = await getAuthorizedBrochureBySlug(req.params.brochureSlug);
  if (authorized.status) {
    return res
      .status(authorized.status)
      .json({ success: false, message: authorized.message });
  }
  let signedUrl;
  try {
    signedUrl = getAuthenticatedAssetUrl({
      publicId: authorized.publicId,
      resourceType: "raw",
      expiresInSeconds: 300,
    });
  } catch {
    return res
      .status(500)
      .json({ success: false, message: "Brochure download is unavailable" });
  }
  let upstream;
  try {
    upstream = await fetch(signedUrl, {
      signal: AbortSignal.timeout(30000),
      redirect: "follow",
    });
  } catch {
    return res
      .status(502)
      .json({ success: false, message: "Brochure download is unavailable" });
  }
  if (!upstream.ok) {
    return res.status(upstream.status === 404 ? 404 : 502).json({
      success: false,
      message:
        upstream.status === 404
          ? "Brochure file not found"
          : "Brochure download is unavailable",
    });
  }

  const eventId =
    req.get("X-Brochure-Event-Id")?.trim() ||
    req.get("Idempotency-Key")?.trim() ||
    randomUUID();
  if (eventId.length > 128) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid download event ID" });
  }
  const downloadedAt = new Date();
  const lead = req.brochureLead;
  await Lead.updateOne(
    { _id: lead._id, "downloadHistory.eventId": { $ne: eventId } },
    {
      $push: {
        downloadHistory: {
          eventId,
          brochureId: authorized.brochure.id,
          brochureSlug: authorized.brochure.slug,
          brochureName: authorized.brochure.name,
          productId: "",
          productSlug: "",
          productName: "",
          downloadedAt,
          sessionId: req.brochureSessionId,
          status: "initiated",
          ip: req.ip || "",
          userAgent: req.get("User-Agent") || "",
        },
      },
    },
    { runValidators: true },
  );

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${authorized.brochure.slug}-brochure.pdf"`,
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) res.setHeader("Content-Length", contentLength);

  let trackingFinished = false;
  const completeDownload = () => {
    if (trackingFinished) return;
    trackingFinished = true;
    void Lead.updateOne(
      {
        _id: lead._id,
        downloadHistory: { $elemMatch: { eventId, status: "initiated" } },
      },
      {
        $inc: { downloadCount: 1 },
        $set: {
          lastDownloadedAt: new Date(),
          "downloadHistory.$.status": "completed",
          "downloadHistory.$.downloadedAt": new Date(),
        },
      },
      { runValidators: true },
    ).catch(() => {});
  };
  res.once("finish", completeDownload);
  res.once("close", () => {
    if (!res.writableFinished) {
      void Lead.updateOne(
        {
          _id: lead._id,
          downloadHistory: { $elemMatch: { eventId, status: "initiated" } },
        },
        {
          $set: {
            "downloadHistory.$.status": "failed",
            "downloadHistory.$.downloadedAt": new Date(),
          },
        },
        { runValidators: true },
      ).catch(() => {});
    }
  });
  return Readable.fromWeb(upstream.body).pipe(res);
};

export const trackBrochureView = async (req, res) => {
  const { data, error } = validateDownloadParams(req.params);
  if (error)
    return res.status(400).json({ success: false, message: error.message });

  const authorized = await getAuthorizedBrochureProduct(data.productSlug);
  if (authorized.status) {
    return res
      .status(authorized.status)
      .json({ success: false, message: authorized.message });
  }

  const requestedEventId =
    typeof req.body?.eventId === "string" ? req.body.eventId.trim() : "";
  const eventId =
    requestedEventId || req.get("X-Brochure-Event-Id")?.trim() || randomUUID();
  if (eventId.length > 128) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid view event ID" });
  }

  const viewedAt = new Date();
  const lead = req.brochureLead;
  try {
    const updated = await Lead.updateOne(
      {
        _id: lead._id,
        "viewHistory.eventId": { $ne: eventId },
      },
      {
        $inc: { viewCount: 1 },
        $set: { lastViewedAt: viewedAt },
        $push: {
          viewHistory: {
            eventId,
            brochureId: authorized.brochure.id,
            brochureSlug: authorized.brochure.slug,
            productId: String(authorized.product._id),
            productSlug: authorized.product.slug,
            productName: authorized.product.name,
            viewedAt,
            sessionId: req.brochureSessionId,
            ip: req.ip || "",
            userAgent: req.get("User-Agent") || "",
          },
        },
      },
      { runValidators: true },
    );

    if (updated.matchedCount === 0) {
      const leadStillExists = await Lead.exists({ _id: lead._id });
      if (!leadStillExists) {
        console.error(
          "Brochure view tracking failed: associated lead not found",
          {
            leadId: String(lead._id),
            sessionId: req.brochureSessionId,
            productSlug: authorized.product.slug,
            eventId,
            eventType: "view",
          },
        );
        return res
          .status(404)
          .json({ success: false, message: "Lead not found" });
      }

      console.info("Brochure view event already recorded", {
        leadId: String(lead._id),
        sessionId: req.brochureSessionId,
        productSlug: authorized.product.slug,
        eventId,
        eventType: "view",
        recorded: false,
      });
      return res.status(200).json({
        success: true,
        recorded: false,
        eventId,
        message: "View event already recorded",
      });
    }

    const recorded = updated.modifiedCount === 1;
    if (!recorded) {
      console.info("Brochure view event already recorded", {
        leadId: String(lead._id),
        sessionId: req.brochureSessionId,
        productSlug: authorized.product.slug,
        eventId,
        eventType: "view",
        recorded: false,
      });
      return res.status(200).json({
        success: true,
        recorded: false,
        eventId,
        message: "View event already recorded",
      });
    }

    console.info("Brochure view tracked", {
      leadId: String(lead._id),
      sessionId: req.brochureSessionId,
      productSlug: authorized.product.slug,
      eventId,
      eventType: "view",
      recorded: true,
    });

    return res.status(200).json({
      success: true,
      recorded: true,
      eventId,
      message: "View event recorded",
    });
  } catch (trackingError) {
    console.error("Brochure view tracking failed", {
      leadId: String(lead._id),
      sessionId: req.brochureSessionId,
      productSlug: authorized.product.slug,
      eventId,
      eventType: "view",
      error: trackingError?.message || "unknown",
    });
    return res
      .status(500)
      .json({ success: false, message: "View tracking could not be recorded" });
  }
};

export const downloadBrochure = async (req, res) => {
  const { data, error } = validateDownloadParams(req.params);
  if (error)
    return res
      .status(400)
      .json({ success: false, message: error.message, field: error.field });

  const lead = req.brochureLead;
  const downloadedAt = new Date();
  const authorized = await getAuthorizedBrochureProduct(data.productSlug);
  if (authorized.status) {
    return res.status(authorized.status).json({
      success: false,
      message: authorized.message,
    });
  }

  let signedUrl;
  try {
    signedUrl = getAuthenticatedAssetUrl({
      publicId: authorized.publicId,
      resourceType: "raw",
      expiresInSeconds: 300,
    });
  } catch {
    return res
      .status(500)
      .json({ success: false, message: "Brochure download is unavailable" });
  }

  let upstream;
  try {
    upstream = await fetch(signedUrl, {
      signal: AbortSignal.timeout(30000),
      redirect: "follow",
    });
  } catch {
    return res
      .status(502)
      .json({ success: false, message: "Brochure download is unavailable" });
  }

  if (!upstream.ok) {
    return res.status(upstream.status === 404 ? 404 : 502).json({
      success: false,
      message:
        upstream.status === 404
          ? "Brochure file not found"
          : "Brochure download is unavailable",
    });
  }

  const filename = `${String(authorized.product.slug).replace(/[^a-z0-9_-]/gi, "-")}-brochure.pdf`;
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) res.setHeader("Content-Length", contentLength);

  const eventId =
    req.get("X-Brochure-Event-Id")?.trim() ||
    req.get("Idempotency-Key")?.trim() ||
    randomUUID();
  if (eventId.length > 128) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid download event ID" });
  }

  let trackingInitiated = false;
  let trackingFinished = false;

  const recordInitiatedDownload = async () => {
    const persistenceContext = {
      leadId: String(lead._id),
      sessionId: req.brochureSessionId,
      productSlug: authorized.product.slug,
      eventId,
      eventType: "download",
      persistence: "initiated",
    };
    try {
      const initiated = await retryMongoOperation(
        () =>
          Lead.updateOne(
            {
              _id: lead._id,
              "downloadHistory.eventId": { $ne: eventId },
            },
            {
              $push: {
                downloadHistory: {
                  eventId,
                  brochureId: authorized.brochure.id,
                  brochureSlug: authorized.brochure.slug,
                  productId: String(authorized.product._id),
                  productSlug: authorized.product.slug,
                  productName: authorized.product.name,
                  downloadedAt,
                  sessionId: req.brochureSessionId,
                  status: "initiated",
                  ip: req.ip || "",
                  userAgent: req.get("User-Agent") || "",
                },
              },
            },
            { runValidators: true },
          ),
        persistenceContext,
      );

      if (initiated.matchedCount === 0) {
        const leadStillExists = await Lead.exists({ _id: lead._id });
        if (!leadStillExists) {
          console.error(
            "Brochure download tracking failed: associated lead not found",
            persistenceContext,
          );
        } else {
          console.info("Brochure download event already recorded", {
            ...persistenceContext,
            trackingPersistence: "duplicate",
          });
        }
        return;
      }

      trackingInitiated = initiated.modifiedCount === 1;
      console.info("Brochure download initiated", {
        leadId: String(lead._id),
        sessionId: req.brochureSessionId,
        productSlug: authorized.product.slug,
        eventId,
        eventType: "download",
        trackingPersistence: trackingInitiated ? "stored" : "duplicate",
      });
    } catch (trackingError) {
      console.error("Brochure download tracking failed", {
        leadId: String(lead._id),
        sessionId: req.brochureSessionId,
        productSlug: authorized.product.slug,
        eventId,
        eventType: "download",
        persistence: "initiated",
        error: trackingError?.message || "unknown",
      });
    }
  };

  await recordInitiatedDownload();

  const recordCompletedDownload = async () => {
    if (trackingFinished || !trackingInitiated) return;
    trackingFinished = true;
    const completedAt = new Date();
    const persistenceContext = {
      leadId: String(lead._id),
      sessionId: req.brochureSessionId,
      productSlug: authorized.product.slug,
      eventId,
      eventType: "download",
      persistence: "completed",
    };
    try {
      const updated = await retryMongoOperation(
        () =>
          Lead.updateOne(
            {
              _id: lead._id,
              downloadHistory: {
                $elemMatch: { eventId, status: "initiated" },
              },
            },
            {
              $inc: { downloadCount: 1 },
              $set: {
                lastDownloadedAt: completedAt,
                "downloadHistory.$.status": "completed",
                "downloadHistory.$.downloadedAt": completedAt,
              },
            },
            { runValidators: true },
          ),
        persistenceContext,
      );

      if (updated.modifiedCount === 1) {
        console.info("Brochure download completed", persistenceContext);
        return;
      }

      console.info(
        "Brochure download completion already persisted or event unavailable",
        {
          ...persistenceContext,
          outcome: "idempotent-no-op",
          matchedCount: updated.matchedCount,
          modifiedCount: updated.modifiedCount,
        },
      );
    } catch (trackingError) {
      console.error("Brochure download completion tracking failed", {
        ...persistenceContext,
        error: trackingError?.message || "unknown",
      });
    }
  };

  const recordFailedDownload = async (reason) => {
    if (!trackingInitiated) return;
    const persistenceContext = {
      leadId: String(lead._id),
      sessionId: req.brochureSessionId,
      productSlug: authorized.product.slug,
      eventId,
      eventType: "download",
      persistence: "failed",
    };
    try {
      const updated = await retryMongoOperation(
        () =>
          Lead.updateOne(
            {
              _id: lead._id,
              downloadHistory: { $elemMatch: { eventId, status: "initiated" } },
            },
            {
              $set: {
                "downloadHistory.$.status": "failed",
                "downloadHistory.$.downloadedAt": new Date(),
              },
            },
            { runValidators: true },
          ),
        { ...persistenceContext, error: reason },
      );
      console.error("Brochure download stream failed", {
        ...persistenceContext,
        error: reason,
        matchedCount: updated.matchedCount,
        modifiedCount: updated.modifiedCount,
      });
    } catch (trackingError) {
      console.error("Brochure download failed-status persistence failed", {
        ...persistenceContext,
        error: trackingError?.message || "unknown",
      });
    }
  };

  res.once("finish", () => {
    void recordCompletedDownload();
  });

  res.once("close", () => {
    if (!res.writableFinished) {
      void recordFailedDownload("HTTP response closed before finish");
    }
  });

  const upstreamStream = Readable.fromWeb(upstream.body);
  upstreamStream.once("error", (streamError) => {
    void recordFailedDownload(streamError?.message || "unknown");
    if (!res.headersSent) {
      res
        .status(502)
        .json({ success: false, message: "Brochure download is unavailable" });
    } else if (!res.destroyed) {
      res.destroy(streamError);
    }
  });
  upstreamStream.once("aborted", () => {
    void recordFailedDownload("Upstream PDF stream aborted");
  });

  return upstreamStream.pipe(res);
};
