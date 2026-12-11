import express from "express";
import asyncHandler from "../../../middleware/asyncHandler.js";
import { requirePermission } from "../../../middleware/requireAuth.js";
import { validateParamObjectId } from "../../../middleware/validateObjectId.js";
import { adminResponse } from "../../admin/common/middleware/adminResponse.js";
import * as controller from "../controllers/brochureController.js";
import { brochureUploadMiddleware } from "../services/brochureService.js";

const router = express.Router();
router.use(adminResponse);

router.get(
  "/",
  requirePermission("brochures.read"),
  asyncHandler(controller.listBrochures),
);
router.post(
  "/",
  requirePermission("brochures.create"),
  brochureUploadMiddleware,
  asyncHandler(controller.createBrochure),
);
router.get(
  "/:id",
  validateParamObjectId("id", "Brochure ID"),
  requirePermission("brochures.read"),
  asyncHandler(controller.getBrochure),
);
router.put(
  "/:id",
  validateParamObjectId("id", "Brochure ID"),
  requirePermission("brochures.update"),
  asyncHandler(controller.updateBrochure),
);
router.post(
  "/:id/replace",
  validateParamObjectId("id", "Brochure ID"),
  requirePermission("brochures.update"),
  brochureUploadMiddleware,
  asyncHandler(controller.replaceBrochure),
);
router.patch(
  "/:id/status",
  validateParamObjectId("id", "Brochure ID"),
  requirePermission("brochures.update"),
  asyncHandler(controller.setBrochureStatus),
);
router.delete(
  "/:id",
  validateParamObjectId("id", "Brochure ID"),
  requirePermission("brochures.delete"),
  asyncHandler(controller.deleteBrochure),
);
router.get(
  "/:id/products",
  validateParamObjectId("id", "Brochure ID"),
  requirePermission("brochures.read"),
  asyncHandler(controller.getAssociatedProducts),
);

export default router;
