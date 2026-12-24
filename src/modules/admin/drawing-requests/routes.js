import express from "express";
import asyncHandler from "../../../middleware/asyncHandler.js";
import * as controller from "./controller.js";
import { requirePermission } from "../../../middleware/requireAuth.js";

const router = express.Router();
import { adminResponse } from "../common/middleware/adminResponse.js";
router.use(adminResponse);

router.get(
  "/",
  requirePermission("drawingRequests.read"),
  asyncHandler(controller.listDrawingRequests),
);
router.get(
  "/stats/summary",
  requirePermission("drawingRequests.read"),
  asyncHandler(controller.getDrawingRequestStats),
);
router.get(
  "/:id",
  requirePermission("drawingRequests.read"),
  asyncHandler(controller.getDrawingRequest),
);
router.patch(
  "/:id/status",
  requirePermission("drawingRequests.update"),
  asyncHandler(controller.updateDrawingRequestStatus),
);
router.patch(
  "/:id/assign",
  requirePermission("drawingRequests.update"),
  asyncHandler(controller.assignDrawingRequest),
);
router.post(
  "/:id/notes",
  requirePermission("drawingRequests.update"),
  asyncHandler(controller.addDrawingRequestNote),
);
router.patch(
  "/:id/follow-up",
  requirePermission("drawingRequests.update"),
  asyncHandler(controller.updateDrawingRequestFollowUp),
);
router.get(
  "/:requestId/files/:fileId/download",
  requirePermission("drawingRequests.download"),
  asyncHandler(controller.downloadDrawingFile),
);
router.get(
  "/:requestId/files/:fileId/preview",
  requirePermission("drawingRequests.read"),
  asyncHandler(controller.previewDrawingFile),
);
router.delete(
  "/:id",
  requirePermission("drawingRequests.delete"),
  asyncHandler(controller.deleteDrawingRequest),
);

export default router;
