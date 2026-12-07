import express from "express";
import { createEnquiry } from "../controllers/enquiryController.js";
import asyncHandler from "../../../middleware/asyncHandler.js";
import { createSubmissionRateLimiter } from "../../../config/security.js";
import env from "../../../config/env.js";

const router = express.Router();

router.post(
  "/",
  createSubmissionRateLimiter({
    windowMs: env.formRateLimitWindowMs,
    limit: env.quoteEnquiryRateLimit,
    message: "Too many enquiry submissions. Please try again later.",
  }),
  asyncHandler(createEnquiry),
);

export default router;
