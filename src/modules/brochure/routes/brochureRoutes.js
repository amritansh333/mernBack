import express from "express";
import rateLimit from "express-rate-limit";
import asyncHandler from "../../../middleware/asyncHandler.js";
import {
  checkBrochureSession,
  downloadBrochure,
  viewBrochure,
  requestOtp,
  resendOtp,
  verifyOtp,
  trackBrochureView,
  viewBrochureBySlug,
  downloadBrochureBySlug,
  trackBrochureViewBySlug,
} from "../controllers/brochureController.js";
import { requireBrochureSession } from "../middleware/requireBrochureSession.js";
import Brochure from "../../brochures/models/Brochure.js";

const router = express.Router();

const otpRequestRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many OTP requests, please try again later.",
  },
});

const otpVerifyRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many OTP verification attempts, please try again later.",
  },
});

const brochureDownloadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many brochure download requests, please try again later.",
  },
});

router.get(
  "/public/brochures",
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = 12;
    const search = String(req.query.search || "").trim();
    const mongoQuery = { isActive: true };
    if (search) {
      mongoQuery.$or = [
        { name: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
      ];
    }
    const [total, brochures] = await Promise.all([
      Brochure.countDocuments(mongoQuery),
      Brochure.find(mongoQuery)
        .sort({ name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select("_id name slug description previewUrl isActive")
        .lean(),
    ]);
    res.status(200).json({
      success: true,
      data: brochures.map((brochure) => ({
        id: String(brochure._id),
        name: brochure.name,
        slug: brochure.slug,
        description: brochure.description || "",
        previewUrl: brochure.previewUrl || "",
        isActive: brochure.isActive !== false,
      })),
      meta: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  }),
);

router.post("/request-otp", otpRequestRateLimiter, asyncHandler(requestOtp));
router.post("/verify-otp", otpVerifyRateLimiter, asyncHandler(verifyOtp));
router.post("/resend-otp", otpRequestRateLimiter, asyncHandler(resendOtp));
router.get("/session", asyncHandler(checkBrochureSession));
router.get("/check-session", asyncHandler(checkBrochureSession));
router.get(
  "/view/brochure/:brochureSlug",
  brochureDownloadRateLimiter,
  asyncHandler(requireBrochureSession),
  asyncHandler(viewBrochureBySlug),
);
router.get(
  "/download/brochure/:brochureSlug",
  brochureDownloadRateLimiter,
  asyncHandler(requireBrochureSession),
  asyncHandler(downloadBrochureBySlug),
);
router.post(
  "/view/brochure/:brochureSlug/track",
  brochureDownloadRateLimiter,
  asyncHandler(requireBrochureSession),
  asyncHandler(trackBrochureViewBySlug),
);
router.get(
  "/view/:productSlug",
  brochureDownloadRateLimiter,
  asyncHandler(requireBrochureSession),
  asyncHandler(viewBrochure),
);
router.get(
  "/download/:productSlug",
  brochureDownloadRateLimiter,
  asyncHandler(requireBrochureSession),
  asyncHandler(downloadBrochure),
);
router.post(
  "/view/:productSlug/track",
  brochureDownloadRateLimiter,
  asyncHandler(requireBrochureSession),
  asyncHandler(trackBrochureView),
);

export default router;
