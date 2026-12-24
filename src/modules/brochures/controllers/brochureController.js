import * as service from "../services/brochureService.js";

export const listBrochures = async (req, res) => {
  const data = await service.listBrochures(req.query);
  res.apiSuccess(data.items, "Brochures fetched", data.meta);
};
export const getBrochure = async (req, res) =>
  res.apiSuccess(await service.getBrochure(req.params.id), "Brochure fetched");
export const createBrochure = async (req, res) =>
  res.apiSuccess(
    await service.createBrochure(req.body, req.file),
    "Brochure created",
  );
export const updateBrochure = async (req, res) =>
  res.apiSuccess(
    await service.updateBrochure(req.params.id, req.body),
    "Brochure updated",
  );
export const replaceBrochure = async (req, res) =>
  res.apiSuccess(
    await service.replaceBrochure(
      req.params.id,
      req.file,
      req.authUser?.id ? String(req.authUser.id) : "",
    ),
    "Brochure replaced",
  );
export const setBrochureStatus = async (req, res) =>
  res.apiSuccess(
    await service.setBrochureStatus(req.params.id, req.body.isActive),
    "Brochure status updated",
  );
export const deleteBrochure = async (req, res) =>
  res.apiSuccess(
    await service.deleteBrochure(req.params.id),
    "Brochure deleted",
  );
export const getAssociatedProducts = async (req, res) =>
  res.apiSuccess(
    await service.getAssociatedProducts(req.params.id),
    "Associated products fetched",
  );
