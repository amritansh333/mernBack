import express from "express";
import crypto from "crypto";
import asyncHandler from "../../../middleware/asyncHandler.js";
import * as controller from "../controllers/drawingRequestController.js";
import {
  drawingUpload,
  rejectDrawingHoneypot,
} from "../middleware/drawingUploadMiddleware.js";
import { createSubmissionRateLimiter } from "../../../config/security.js";
import env from "../../../config/env.js";

const router = express.Router();

router.post(
  "/",
  (req, res, next) => {
    req.drawingRequestCorrelationId =
      req.get("x-correlation-id")?.trim() || crypto.randomUUID();
    res.setHeader("X-Correlation-ID", req.drawingRequestCorrelationId);
    next();
  },
  createSubmissionRateLimiter({
    windowMs: env.formRateLimitWindowMs,
    limit: env.drawingRequestRateLimit,
    message: "Too many drawing submissions. Please try again later.",
  }),
  drawingUpload,
  rejectDrawingHoneypot,
  asyncHandler(controller.createDrawingRequest),
);

export default router;
