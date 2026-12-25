import * as service from "./service.js";

export const getDashboard = async (req, res) => {
  const period = req.query.period || "30d";
  if (!["today", "7d", "30d", "all", "custom"].includes(String(period))) {
    return res.apiError(400, "Invalid dashboard period");
  }
  const payload = await service.getDashboard({
    search: req.query.search || req.query.q || "",
    period,
    status: req.query.status || "all",
    from: req.query.from || req.query.dateFrom || "",
    to: req.query.to || req.query.dateTo || "",
  });
  return res.apiSuccess(payload, "Dashboard data fetched");
};

export default { getDashboard };
