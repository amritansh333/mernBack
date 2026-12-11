import * as service from "./service.js";

export const listLeads = async (req, res) => {
  const page = parseInt(req.query.page || "1", 10);
  const limit = parseInt(req.query.limit || "10", 10);
  const search = req.query.search || req.query.q || "";
  const status = req.query.status || "";
  const activity = req.query.activity || "";
  const result = await service.listLeads({
    page,
    limit,
    search,
    status,
    activity,
  });
  return res.apiSuccess(result.rows, undefined, result.pagination);
};

export const getLeadSummary = async (req, res) => {
  const summary = await service.getLeadSummary({
    search: req.query.search || req.query.q || "",
    status: req.query.status || "",
    activity: req.query.activity || "",
  });
  return res.apiSuccess(summary);
};

export const getLead = async (req, res) => {
  const id = req.params.id;
  const lead = await service.getLead(id);
  return res.apiSuccess(lead);
};

export default { listLeads, getLeadSummary, getLead };
