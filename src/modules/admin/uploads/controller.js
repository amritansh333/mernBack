import * as service from "./service.js";

export const getUploadsRoot = async (req, res) => {
  return res.apiSuccess(
    { message: "Uploads admin endpoint. Use POST /single to upload." },
    "Uploads endpoint",
  );
};

export const uploadSingle = async (req, res) => {
  const folder = req.query.folder || "misc";
  const info = await service.processSingle(req.file, folder);
  return res.apiSuccess(info, "File uploaded");
};

export const uploadMultiple = async (req, res) => {
  const folder = req.query.folder || "misc";
  const info = await service.processMultiple(req.files || [], folder);
  return res.apiSuccess(info, "Files uploaded");
};

export const uploadVideo = async (req, res) => {
  if (!req.file) throw { status: 400, message: "video required" };
  const folder = req.uploadFolder || "events";
  return res.apiSuccess(
    {
      filename: req.file.filename,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
      url: `/uploads/${folder}/${req.file.filename}`,
    },
    "Video uploaded",
  );
};

export default { getUploadsRoot, uploadSingle, uploadMultiple };
