import mongoose from "mongoose";
import * as service from "./service.js";

export const listLeads = async (req, res) => {
  const page = parseInt(req.query.page || "1", 10);
  const limit = parseInt(req.query.limit || "10", 10);
  const search = req.query.search || req.query.q || "";
  const status = req.query.status || "";
  const activity = req.query.activity || "";
  const sourceType = req.query.sourceType || "";
  const dateFrom = req.query.dateFrom || req.query.from || "";
  const dateTo = req.query.dateTo || req.query.to || "";
  const sort = req.query.sort || "";
  const result = await service.listLeads({
    page,
    limit,
    search,
    status,
    activity,
    sourceType,
    dateFrom,
    dateTo,
    sort,
  });
  return res.apiSuccess(result.rows, undefined, result.pagination);
};

export const getLeadSummary = async (req, res) => {
  const summary = await service.getLeadSummary({
    search: req.query.search || req.query.q || "",
    status: req.query.status || "",
    activity: req.query.activity || "",
    sourceType: req.query.sourceType || "",
    dateFrom: req.query.dateFrom || req.query.from || "",
    dateTo: req.query.dateTo || req.query.to || "",
  });
  return res.apiSuccess(summary);
};

export const getLead = async (req, res) => {
  const id = req.params.id;
  if (!/^[a-f\d]{24}$/i.test(id) || !mongoose.isValidObjectId(id)) {
    return res.apiError(400, "Invalid lead ID");
  }
  const lead = await service.getLead(id);
  if (!lead) {
    return res.apiError(404, "Lead not found");
  }
  return res.apiSuccess(lead);
};

export default { listLeads, getLeadSummary, getLead };
