import Lead from "../../../modules/brochure/models/Lead.js";

const buildLeadFilter = ({
  search = "",
  status = "",
  activity = "",
  sourceType = "",
  dateFrom = "",
  dateTo = "",
} = {}) => {
  const q = (search || "").trim();
  const filter = {};

  if (q) {
    const words = q.split(/\s+/).filter(Boolean);
    filter.$or = [
      { firstName: { $regex: q, $options: "i" } },
      { lastName: { $regex: q, $options: "i" } },
      { email: { $regex: q, $options: "i" } },
      { companyName: { $regex: q, $options: "i" } },
      { mobileNumber: { $regex: q, $options: "i" } },
      { productName: { $regex: q, $options: "i" } },
      { brochureName: { $regex: q, $options: "i" } },
    ];
    if (words.length > 1) {
      filter.$or.push({
        $expr: {
          $regexMatch: {
            input: { $concat: ["$firstName", " ", "$lastName"] },
            regex: q,
            options: "i",
          },
        },
      });
    }
  }

  if (status && status !== "all") {
    filter.status = status;
  }

  if (activity === "viewed") {
    filter["viewHistory.0"] = { $exists: true };
  } else if (activity === "downloaded") {
    filter["downloadHistory.status"] = {
      $in: ["completed", null, ""],
    };
  }

  if (sourceType && sourceType !== "all") {
    if (sourceType === "legacy") {
      filter.sourceType = { $exists: false };
    } else if (sourceType === "product") {
      filter.sourceType = "product";
    } else if (sourceType === "resources") {
      filter.sourceType = "resources";
    } else {
      filter.sourceType = sourceType;
    }
  }

  if (dateFrom || dateTo) {
    const createdAt = {};
    if (dateFrom) {
      const from = new Date(dateFrom);
      if (!Number.isNaN(from.getTime())) createdAt.$gte = from;
    }
    if (dateTo) {
      const to = new Date(dateTo);
      if (!Number.isNaN(to.getTime())) {
        to.setHours(23, 59, 59, 999);
        createdAt.$lte = to;
      }
    }
    if (createdAt.$gte || createdAt.$lte) filter.createdAt = createdAt;
  }

  return filter;
};

export const listLeads = async ({
  page = 1,
  limit = 10,
  search = "",
  status = "",
  activity = "",
  sourceType = "",
  dateFrom = "",
  dateTo = "",
  sort = "",
}) => {
  const filter = buildLeadFilter({
    search,
    status,
    activity,
    sourceType,
    dateFrom,
    dateTo,
  });
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const skip = (safePage - 1) * safeLimit;
  const allowedSortFields = new Set([
    "createdAt",
    "updatedAt",
    "lastDownloadedAt",
    "lastViewedAt",
    "downloadCount",
    "viewCount",
  ]);
  let sortDocument = { createdAt: -1 };
  if (sort) {
    const [sortField, sortDirection] = String(sort).split(":");
    if (allowedSortFields.has(sortField)) {
      sortDocument = {
        [sortField]:
          String(sortDirection).toLowerCase() === "asc" ? 1 : -1,
      };
    }
  }
  const [rows, total] = await Promise.all([
    Lead.find(filter)
      .sort(sortDocument)
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    Lead.countDocuments(filter),
  ]);

  const rowsWithBrochureAnalytics = rows.map((lead) => {
    const history = Array.isArray(lead.downloadHistory)
      ? lead.downloadHistory
      : [];
    const viewHistory = Array.isArray(lead.viewHistory)
      ? lead.viewHistory
      : [];
    const completedDownloads = history.filter(
      (event) =>
        event.status === "completed" ||
        event.status === undefined ||
        event.status === null ||
        event.status === "",
    );
    const uniqueViewEventIds = new Set(
      viewHistory
        .map((event) => event.eventId)
        .filter((eventId) => typeof eventId === "string" && eventId),
    );
    const uniqueDownloadEventIds = new Set(
      completedDownloads
        .map((event) => event.eventId)
        .filter((eventId) => typeof eventId === "string" && eventId),
    );
    const groupedDownloads = completedDownloads.reduce((groups, event) => {
      const isResourcesEvent =
        lead.sourceType === "resources" ||
        (!event.productSlug && event.brochureSlug);
      const key =
        (isResourcesEvent
          ? event.brochureSlug || event.brochureName
          : event.productSlug || event.productName) || "unknown";
      if (
        event.eventId &&
        Array.from(groups.values()).some(
          (item) => item.eventId === event.eventId,
        )
      ) {
        return groups;
      }
      const existing = groups.get(key);
      if (existing) {
        existing.downloadCount += 1;
      } else {
        groups.set(key, {
          productId: event.productId || "",
          productSlug: event.productSlug || "",
          productName:
            event.productName || event.productSlug || "Unknown brochure",
          brochureId: event.brochureId || "",
          brochureSlug: event.brochureSlug || "",
          brochureName:
            event.brochureName || event.brochureSlug || "Unknown brochure",
          downloadCount: 1,
          downloadedAt: event.downloadedAt,
          eventId: event.eventId || "",
        });
      }
      return groups;
    }, new Map());

    return {
      ...lead,
      downloadHistory: history,
      viewHistory,
      brochureDownloads: Array.from(groupedDownloads.values()),
    };
  });

  return {
    rows: rowsWithBrochureAnalytics,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
};

export const getLeadSummary = async ({
  search = "",
  status = "",
  activity = "",
  sourceType = "",
  dateFrom = "",
  dateTo = "",
} = {}) => {
  const filter = buildLeadFilter({
    search,
    status,
    activity,
    sourceType,
    dateFrom,
    dateTo,
  });
  const [totals] = await Lead.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        totalLeads: { $sum: 1 },
        verifiedLeads: {
          $sum: {
            $cond: [
              {
                $in: [
                  "$status",
                  ["verified", "otp_verified", "download_authorized"],
                ],
              },
              1,
              0,
            ],
          },
        },
        totalBrochureViews: { $sum: { $ifNull: ["$viewCount", 0] } },
        totalDownloads: { $sum: { $ifNull: ["$downloadCount", 0] } },
        viewedProducts: { $push: "$viewHistory.productSlug" },
        downloadedProducts: {
          $push: {
            $map: {
              input: {
                $filter: {
                  input: { $ifNull: ["$downloadHistory", []] },
                  as: "event",
                  cond: {
                    $in: [
                      { $ifNull: ["$$event.status", ""] },
                      ["completed", ""],
                    ],
                  },
                },
              },
              as: "event",
              in: "$$event.productSlug",
            },
          },
        },
      },
    },
  ]).allowDiskUse(false);

  const uniqueValues = (nestedArrays = []) =>
    new Set(
      (Array.isArray(nestedArrays) ? nestedArrays : [])
        .flatMap((values) => (Array.isArray(values) ? values : [values]))
        .filter((value) => typeof value === "string" && value),
    ).size;

  return {
    totalLeads: totals?.totalLeads || 0,
    verifiedLeads: totals?.verifiedLeads || 0,
    totalBrochureViews: totals?.totalBrochureViews || 0,
    totalDownloads: totals?.totalDownloads || 0,
    uniqueProductsViewed: uniqueValues(totals?.viewedProducts),
    uniqueProductsDownloaded: uniqueValues(totals?.downloadedProducts),
  };
};

export const getLead = async (id) => {
  const lead = await Lead.findById(id).lean();
  if (!lead) return null;
  return {
    ...lead,
    downloadHistory: Array.isArray(lead.downloadHistory)
      ? lead.downloadHistory
      : [],
    viewHistory: Array.isArray(lead.viewHistory) ? lead.viewHistory : [],
  };
};

export default { listLeads, getLeadSummary, getLead };
