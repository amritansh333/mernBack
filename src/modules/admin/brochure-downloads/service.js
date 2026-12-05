import mongoose from "mongoose";
import BrochureLead from "../../brochure/models/Lead.js";

export const listDownloads = async ({ page = 1, limit = 10, search = "" }) => {
  const Model = mongoose.models.Lead || BrochureLead;
  if (!Model)
    return { rows: [], pagination: { page, limit, total: 0, pages: 1 } };

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(Number(limit) || 10, 100));
  const skip = (safePage - 1) * safeLimit;
  const q = (search || "").trim();

  const pipeline = [
    { $unwind: "$downloadHistory" },
    {
      $match: {
        $or: [
          { "downloadHistory.status": "completed" },
          { "downloadHistory.status": { $exists: false } },
          { "downloadHistory.status": "" },
        ],
        "downloadHistory.eventId": { $type: "string", $ne: "" },
      },
    },
  ];
  if (q) {
    pipeline.push({
      $match: {
        $or: [
          { firstName: { $regex: q, $options: "i" } },
          { lastName: { $regex: q, $options: "i" } },
          { email: { $regex: q, $options: "i" } },
          { companyName: { $regex: q, $options: "i" } },
          { "downloadHistory.productName": { $regex: q, $options: "i" } },
          { "downloadHistory.productSlug": { $regex: q, $options: "i" } },
        ],
      },
    });
  }
  pipeline.push(
    {
      $group: {
        _id: "$downloadHistory.eventId",
        leadId: { $first: "$_id" },
        firstName: { $first: "$firstName" },
        lastName: { $first: "$lastName" },
        email: { $first: "$email" },
        companyName: { $first: "$companyName" },
        mobileNumber: { $first: "$mobileNumber" },
        event: { $first: "$downloadHistory" },
      },
    },
    { $set: { downloadedAt: "$event.downloadedAt" } },
    { $sort: { downloadedAt: -1 } },
  );

  const [rows, countRows] = await Promise.all([
    Model.aggregate([
      ...pipeline,
      { $skip: skip },
      { $limit: safeLimit },
      {
        $project: {
          _id: 0,
          eventId: "$_id",
          leadId: "$leadId",
          customerName: {
            $trim: {
              input: {
                $concat: [
                  { $ifNull: ["$firstName", ""] },
                  " ",
                  { $ifNull: ["$lastName", ""] },
                ],
              },
            },
          },
          firstName: "$firstName",
          lastName: "$lastName",
          email: "$email",
          companyName: "$companyName",
          mobileNumber: "$mobileNumber",
          productId: "$event.productId",
          productSlug: "$event.productSlug",
          productName: "$event.productName",
          downloadedAt: "$downloadedAt",
          sessionId: "$event.sessionId",
          status: { $ifNull: ["$event.status", "completed"] },
        },
      },
    ]),
    Model.aggregate([...pipeline, { $count: "total" }]),
  ]);
  const total = countRows[0]?.total || 0;

  return {
    rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

export const getDownload = async (id) => {
  const Model = mongoose.models.Lead || BrochureLead;
  if (!Model) return null;
  return Model.findById(id).lean();
};

export default { listDownloads, getDownload };
