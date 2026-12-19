import * as service from "../../../services/images/entityImageService.js";

export const uploadImages = async (req, res) =>
  res.apiSuccess(
    await service.uploadEntityImages(
      req.params.entity,
      req.params.id,
      req.files,
    ),
    "Images uploaded",
  );

export const getImages = async (req, res) =>
  res.apiSuccess(
    await service.getEntityImages(req.params.entity, req.params.id),
    "Gallery fetched",
  );

export const deleteImage = async (req, res) =>
  res.apiSuccess(
    await service.deleteEntityImage(
      req.params.entity,
      req.params.id,
      req.params.imageId,
    ),
    "Image deleted",
  );

export const setPrimary = async (req, res) =>
  res.apiSuccess(
    await service.setPrimaryImage(
      req.params.entity,
      req.params.id,
      req.params.imageId,
    ),
    "Primary image updated",
  );

export const reorder = async (req, res) =>
  res.apiSuccess(
    await service.reorderEntityImages(
      req.params.entity,
      req.params.id,
      req.body?.imageIds,
    ),
    "Images reordered",
  );

export const updateAltText = async (req, res) =>
  res.apiSuccess(
    await service.updateEntityImageAlt(
      req.params.entity,
      req.params.id,
      req.params.imageId,
      req.body?.alt,
    ),
    "Alt text updated",
  );
