import express from "express";
import upload from "../../../utils/upload.js";
import asyncHandler from "../../../middleware/asyncHandler.js";
import * as controller from "./controller.js";
const router = express.Router();
import { adminResponse } from "../common/middleware/adminResponse.js";
router.use(adminResponse);

router.get("/", asyncHandler(controller.getUploadsRoot));
router.post(
  "/single",
  upload.uploadSingle("misc"),
  asyncHandler(controller.uploadSingle),
);
router.post(
  "/video",
  (req, _res, next) => {
    const rawFolder = String(req.query.folder || "events");
    const folder = rawFolder
      .replace(/\\/g, "/")
      .split("/")
      .filter((segment) => /^[a-z0-9_-]+$/i.test(segment))
      .join("/");
    req.uploadFolder = folder || "events";
    next();
  },
  (req, res, next) => upload.uploadSingle(req.uploadFolder, "video")(req, res, next),
  asyncHandler(controller.uploadVideo),
);

export default router;
