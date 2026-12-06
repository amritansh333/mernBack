import * as brochureService from "./brochureService.js";

export const getBrochure = async (req, res) => {
  const data = await brochureService.getBrochureDetails(req.params.id);
  return res.apiSuccess(data, "Product brochure fetched");
};

export const uploadBrochure = async (req, res) => {
  const data = await brochureService.uploadBrochure(req.params.id, req.file);
  return res.apiSuccess(data, "Product brochure uploaded");
};

export const deleteBrochure = async (req, res) => {
  const data = await brochureService.deleteBrochure(req.params.id);
  return res.apiSuccess(data, "Product brochure removed");
};

