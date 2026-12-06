import express from "express";
import upload from "../../../utils/upload.js";
import asyncHandler from "../../../middleware/asyncHandler.js";
import * as controller from "./controller.js";
import { requirePermission } from "../../../middleware/requireAuth.js";
import { validateParamObjectId } from "../../../middleware/validateObjectId.js";
import * as brochureController from "./brochureController.js";
import { brochureUploadMiddleware } from "./brochureService.js";

const router = express.Router();
import { adminResponse } from "../common/middleware/adminResponse.js";
router.use(adminResponse);

router.get(
  "/:id/brochure",
  validateParamObjectId("id", "Product ID"),
  requirePermission("products.read"),
  asyncHandler(brochureController.getBrochure),
);
router.post(
  "/:id/brochure",
  validateParamObjectId("id", "Product ID"),
  requirePermission("products.update"),
  brochureUploadMiddleware,
  asyncHandler(brochureController.uploadBrochure),
);
router.delete(
  "/:id/brochure",
  validateParamObjectId("id", "Product ID"),
  requirePermission("products.update"),
  asyncHandler(brochureController.deleteBrochure),
);

router.get(
  "/",
  requirePermission("products.read"),
  asyncHandler(controller.listProducts),
);
router.get(
  "/search",
  requirePermission("products.read"),
  asyncHandler(controller.listProducts),
);
router.get(
  "/:id",
  requirePermission("products.read"),
  asyncHandler(controller.getProduct),
);

router.post(
  "/",
  requirePermission("products.create"),
  upload.uploadSingle("products"),
  asyncHandler(controller.createProduct),
);
router.put(
  "/:id",
  requirePermission("products.update"),
  upload.uploadSingle("products"),
  asyncHandler(controller.updateProduct),
);
router.patch(
  "/:id",
  requirePermission("products.update"),
  upload.uploadSingle("products"),
  asyncHandler(controller.updateProduct),
);

router.delete(
  "/:id",
  requirePermission("products.delete"),
  asyncHandler(controller.deleteProduct),
);
router.post(
  "/bulk-delete",
  requirePermission("products.delete"),
  asyncHandler(controller.bulkDelete),
);
router.patch(
  "/bulk-status",
  requirePermission("products.update"),
  asyncHandler(controller.bulkStatusUpdate),
);

export default router;
