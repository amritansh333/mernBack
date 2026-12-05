import Lead from "../../../modules/brochure/models/Lead.js";

export const listLeads = async ({ page = 1, limit = 10, search = "" }) => {
  const q = (search || "").trim();
  const filter = q
    ? {
        $or: [
          { firstName: { $regex: q, $options: "i" } },
          { lastName: { $regex: q, $options: "i" } },
          { email: { $regex: q, $options: "i" } },
          { companyName: { $regex: q, $options: "i" } },
          { mobileNumber: { $regex: q, $options: "i" } },
          { productName: { $regex: q, $options: "i" } },
        ],
      }
    : {};

  const skip = Math.max(0, page - 1) * limit;
  const [rows, total] = await Promise.all([
    Lead.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Lead.countDocuments(filter),
  ]);

  const rowsWithBrochureAnalytics = rows.map((lead) => {
    const history = (
      Array.isArray(lead.downloadHistory) ? lead.downloadHistory : []
    ).map(({ ip, userAgent, ...event }) => event);
    const viewHistory = (
      Array.isArray(lead.viewHistory) ? lead.viewHistory : []
    ).map(({ ip, userAgent, ...event }) => event);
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
      const key = event.productSlug || event.productName || "unknown";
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
      viewCount:
        typeof lead.viewCount === "number"
          ? lead.viewCount
          : uniqueViewEventIds.size ||
            viewHistory.filter((event) => event.eventId).length,
      downloadCount: uniqueDownloadEventIds.size || completedDownloads.length,
      brochureDownloads: Array.from(groupedDownloads.values()),
    };
  });

  return {
    rows: rowsWithBrochureAnalytics,
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

export const getLead = async (id) => {
  const lead = await Lead.findById(id).lean();
  if (!lead) return null;
  const downloadHistory = (
    Array.isArray(lead.downloadHistory) ? lead.downloadHistory : []
  ).map(({ ip, userAgent, ...event }) => event);
  const viewHistory = (
    Array.isArray(lead.viewHistory) ? lead.viewHistory : []
  ).map(({ ip, userAgent, ...event }) => event);
  const completedDownloads = downloadHistory.filter(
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
  return {
    ...lead,
    downloadHistory,
    viewHistory,
    downloadCount: uniqueDownloadEventIds.size || completedDownloads.length,
    viewCount: uniqueViewEventIds.size || viewHistory.length,
  };
};

export default { listLeads, getLead };
