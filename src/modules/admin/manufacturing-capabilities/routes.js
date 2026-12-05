import express from "express";
import asyncHandler from "../../../middleware/asyncHandler.js";
import { adminResponse } from "../common/middleware/adminResponse.js";
import { requirePermission } from "../../../middleware/requireAuth.js";
import { validateObjectIdParam } from "../common/middleware/adminValidation.js";
import * as controller from "./controller.js";

const router = express.Router();
router.use(adminResponse);

router.get(
  "/",
  requirePermission("content.read"),
  asyncHandler(controller.list),
);
router.patch(
  "/reorder",
  requirePermission("content.update"),
  asyncHandler(controller.reorder),
);
router.get(
  "/:id",
  validateObjectIdParam("id"),
  requirePermission("content.read"),
  asyncHandler(controller.get),
);
router.post(
  "/",
  requirePermission("content.create"),
  asyncHandler(controller.create),
);
router.put(
  "/:id",
  validateObjectIdParam("id"),
  requirePermission("content.update"),
  asyncHandler(controller.update),
);
router.patch(
  "/:id/publish",
  validateObjectIdParam("id"),
  requirePermission("content.publish"),
  asyncHandler(controller.publish),
);
router.patch(
  "/:id/unpublish",
  validateObjectIdParam("id"),
  requirePermission("content.publish"),
  asyncHandler(controller.unpublish),
);
router.patch(
  "/:id/archive",
  validateObjectIdParam("id"),
  requirePermission("content.update"),
  asyncHandler(controller.archive),
);
router.delete(
  "/:id",
  validateObjectIdParam("id"),
  requirePermission("content.delete"),
  asyncHandler(controller.remove),
);

export default router;
