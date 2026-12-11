import * as service from "./service.js";

export const listEnquiries = async (req, res) => {
  const page = parseInt(req.query.page || "1", 10) || 1;
  const limit = parseInt(req.query.limit || "10", 10) || 10;
  const search = req.query.search || req.query.q || "";
  const status =
    typeof req.query.status === "string" ? req.query.status.trim() : "";

  const result = await service.listEnquiries({
    page,
    limit,
    search,
    status,
    customer: req.query.customer,
    company: req.query.company,
    assignedTo: req.query.assignedTo,
    from: req.query.from,
    to: req.query.to,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
  });
  return res.apiSuccess(result.rows, undefined, result.pagination);
};

export const getEnquiry = async (req, res) => {
  const id = req.params.id;
  const item = await service.getEnquiry(id);

  if (!item) {
    return res.apiError(404, "Enquiry not found");
  }

  return res.apiSuccess(item);
};

export const updateEnquiryStatus = async (req, res) => {
  const id = req.params.id;
  const status =
    typeof req.body.status === "string" ? req.body.status.trim() : "";

  try {
    const item = await service.updateEnquiryStatus(
      id,
      status,
      req.authUser.id,
      req.body.remarks,
    );

    if (!item) {
      return res.apiError(404, "Enquiry not found");
    }

    return res.apiSuccess(item, "Status updated successfully");
  } catch (error) {
    return res.apiError(
      error.statusCode || 500,
      error.message || "Unable to update status",
    );
  }
};

export const assignEnquiry = async (req, res) => {
  const item = await service.assignEnquiry(
    req.params.id,
    req.body.assignedTo,
    req.authUser.id,
  );
  if (!item) return res.apiError(404, "Enquiry not found");
  return res.apiSuccess(item, "Enquiry assigned successfully");
};

export const addEnquiryNote = async (req, res) => {
  try {
    const item = await service.addEnquiryNote(
      req.params.id,
      req.body.content,
      req.authUser.id,
    );
    if (!item) return res.apiError(404, "Enquiry not found");
    return res.apiSuccess(item, "Internal note added successfully");
  } catch (error) {
    return res.apiError(error.statusCode || 500, error.message);
  }
};

export const updateEnquiryFollowUp = async (req, res) => {
  try {
    const item = await service.updateEnquiryFollowUp(
      req.params.id,
      req.body.followUpDate,
      req.authUser.id,
    );
    if (!item) return res.apiError(404, "Enquiry not found");
    return res.apiSuccess(item, "Follow-up date updated successfully");
  } catch (error) {
    return res.apiError(error.statusCode || 500, error.message);
  }
};

export default {
  listEnquiries,
  getEnquiry,
  updateEnquiryStatus,
  assignEnquiry,
  addEnquiryNote,
  updateEnquiryFollowUp,
};
