import * as service from "./service.js";

export const listDrawingRequests = async (req, res) => {
  const page = parseInt(req.query.page || "1", 10) || 1;
  const limit = parseInt(req.query.limit || "10", 10) || 10;
  const search = req.query.search || req.query.q || "";
  const status =
    typeof req.query.status === "string" ? req.query.status.trim() : "";
  const sortBy = req.query.sortBy || "createdAt";
  const sortOrder = req.query.sortOrder || "desc";

  const result = await service.listDrawingRequests({
    page,
    limit,
    search,
    status,
    sortBy,
    sortOrder,
    customer: req.query.customer,
    company: req.query.company,
    assignedTo: req.query.assignedTo,
    from: req.query.from,
    to: req.query.to,
    followUpFrom: req.query.followUpFrom,
    followUpTo: req.query.followUpTo,
  });
  return res.apiSuccess(result.rows, undefined, result.pagination);
};

export const getDrawingRequestStats = async (req, res) => {
  const result = await service.getDrawingRequestStats();
  return res.apiSuccess(result);
};

export const getDrawingRequest = async (req, res) => {
  const id = req.params.id;
  const item = await service.getDrawingRequest(id);

  if (!item) {
    return res.apiError(404, "Drawing request not found");
  }

  return res.apiSuccess(item);
};

export const updateDrawingRequestStatus = async (req, res) => {
  const id = req.params.id;
  const status =
    typeof req.body.status === "string" ? req.body.status.trim() : "";

  try {
    const item = await service.updateDrawingRequestStatus(
      id,
      status,
      req.authUser.id,
      req.body.remarks,
    );

    if (!item) {
      return res.apiError(404, "Drawing request not found");
    }

    return res.apiSuccess(item, "Status updated successfully");
  } catch (error) {
    return res.apiError(
      error.statusCode || 500,
      error.message || "Unable to update status",
    );
  }
};

export const deleteDrawingRequest = async (req, res) => {
  const id = req.params.id;
  const item = await service.deleteDrawingRequest(id);

  if (!item) {
    return res.apiError(404, "Drawing request not found");
  }

  return res.apiSuccess(true, "Drawing request deleted successfully");
};

export const assignDrawingRequest = async (req, res) => {
  try {
    const item = await service.assignDrawingRequest(
      req.params.id,
      req.body.assignedTo,
      req.authUser.id,
    );
    if (!item) return res.apiError(404, "Drawing request not found");
    return res.apiSuccess(item, "Drawing request assigned successfully");
  } catch (error) {
    return res.apiError(error.statusCode || 500, error.message);
  }
};

export const addDrawingRequestNote = async (req, res) => {
  try {
    const item = await service.addDrawingRequestNote(
      req.params.id,
      req.body.content,
      req.authUser.id,
    );
    if (!item) return res.apiError(404, "Drawing request not found");
    return res.apiSuccess(item, "Internal note added successfully");
  } catch (error) {
    return res.apiError(error.statusCode || 500, error.message);
  }
};

export const updateDrawingRequestFollowUp = async (req, res) => {
  try {
    const item = await service.updateDrawingRequestFollowUp(
      req.params.id,
      req.body.followUpDate,
      req.authUser.id,
    );
    if (!item) return res.apiError(404, "Drawing request not found");
    return res.apiSuccess(item, "Follow-up date updated successfully");
  } catch (error) {
    return res.apiError(error.statusCode || 500, error.message);
  }
};

export const downloadDrawingFile = async (req, res) => {
  try {
    const result = await service.downloadDrawingFile({
      requestId: req.params.requestId,
      fileId: req.params.fileId,
      adminId: req.authUser.id,
      ip: req.ip,
      userAgent: req.get("user-agent") || "",
    });
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${result.filename}"`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Type", result.contentType);
    if (result.response.body) {
      if (typeof result.response.body.pipe === "function") {
        return result.response.body.pipe(res);
      }
      const webStream = result.response.body;
      const reader = webStream.getReader();
      const pump = () =>
        reader.read().then(({ done, value }) => {
          if (done) return res.end();
          res.write(Buffer.from(value));
          return pump();
        });
      return pump();
    }
    return res.end();
  } catch (error) {
    return res.apiError(
      error.statusCode || 500,
      error.message || "Unable to download drawing",
    );
  }
};

export const previewDrawingFile = async (req, res) => {
  try {
    const result = await service.previewDrawingFile({
      requestId: req.params.requestId,
      fileId: req.params.fileId,
    });
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${result.filename}"`,
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Type", result.contentType);
    if (result.response.body) {
      if (typeof result.response.body.pipe === "function")
        return result.response.body.pipe(res);
      const reader = result.response.body.getReader();
      const pump = () =>
        reader.read().then(({ done, value }) => {
          if (done) return res.end();
          res.write(Buffer.from(value));
          return pump();
        });
      return pump();
    }
    return res.end();
  } catch (error) {
    return res.apiError(
      error.statusCode || 500,
      error.message || "Unable to preview drawing",
    );
  }
};

export default {
  listDrawingRequests,
  getDrawingRequestStats,
  getDrawingRequest,
  updateDrawingRequestStatus,
  deleteDrawingRequest,
  assignDrawingRequest,
  addDrawingRequestNote,
  updateDrawingRequestFollowUp,
  previewDrawingFile,
  downloadDrawingFile,
};
