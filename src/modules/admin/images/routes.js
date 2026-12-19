import express from "express";
import mongoose from "mongoose";
import multer from "multer";
import asyncHandler from "../../../middleware/asyncHandler.js";
import { requirePermission } from "../../../middleware/requireAuth.js";
import { adminResponse } from "../common/middleware/adminResponse.js";
import * as controller from "./controller.js";

const router = express.Router();
router.use(adminResponse);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Number(process.env.IMAGE_MAX_BYTES || 10 * 1024 * 1024),
  },
});

const requireEntityUpdatePermission = (req, res, next) => {
  const permissionByEntity = {
    products: "products.update",
    categories: "categories.update",
    subcategories: "subcategories.update",
    brands: "brands.update",
    blogs: "blogGallery.update",
    industries: "industries.update",
  };
  const permission = permissionByEntity[req.params.entity];
  if (!permission)
    return res
      .status(404)
      .json({ success: false, message: "Invalid entity type" });
  return requirePermission(permission)(req, res, next);
};

const validateEntityId = (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res
      .status(400)
      .json({ success: false, message: "Invalid entity ID" });
  }
  return next();
};

router.get(
  "/:entity/:id/images",
  requireEntityUpdatePermission,
  validateEntityId,
  asyncHandler(controller.getImages),
);

router.post(
  "/:entity/:id/images",
  requireEntityUpdatePermission,
  validateEntityId,
  upload.array("images", Number(process.env.IMAGE_MAX_FILES || 100)),
  asyncHandler(controller.uploadImages),
);
router.delete(
  "/:entity/:id/images/:imageId",
  requireEntityUpdatePermission,
  validateEntityId,
  asyncHandler(controller.deleteImage),
);
router.patch(
  "/:entity/:id/images/:imageId/primary",
  requireEntityUpdatePermission,
  validateEntityId,
  asyncHandler(controller.setPrimary),
);
router.patch(
  "/:entity/:id/images/reorder",
  requireEntityUpdatePermission,
  validateEntityId,
  asyncHandler(controller.reorder),
);
router.patch(
  "/:entity/:id/images/:imageId/alt",
  requireEntityUpdatePermission,
  validateEntityId,
  asyncHandler(controller.updateAltText),
);

export default router;
