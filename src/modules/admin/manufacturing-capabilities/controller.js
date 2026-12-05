import ManufacturingCapability from "../../../models/ManufacturingCapability.js";

const normalizeSlug = (value) =>
  String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const sanitizePayload = (body) => {
  const payload = { ...body };
  if (!payload.slug && payload.title)
    payload.slug = normalizeSlug(payload.title);
  if (payload.slug) payload.slug = normalizeSlug(payload.slug);
  if (payload.media)
    payload.media = payload.media.map((item, index) => ({
      ...item,
      displayOrder: item.displayOrder ?? index,
    }));
  return payload;
};

export const list = async (req, res) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 200);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) filter.$text = { $search: req.query.search };
  const [items, total] = await Promise.all([
    ManufacturingCapability.find(filter)
      .sort({ displayOrder: 1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    ManufacturingCapability.countDocuments(filter),
  ]);
  return res.apiSuccess(
    { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } },
    "Manufacturing capabilities fetched",
  );
};

export const get = async (req, res) => {
  const item = await ManufacturingCapability.findById(req.params.id);
  if (!item)
    throw { status: 404, message: "Manufacturing capability not found" };
  return res.apiSuccess(item, "Manufacturing capability fetched");
};

export const create = async (req, res) => {
  const payload = sanitizePayload(req.body);
  if (!payload.title) throw { status: 400, message: "Title is required" };
  if (!payload.slug) throw { status: 400, message: "Slug is required" };
  if (payload.status === "published" && !payload.publishedAt)
    payload.publishedAt = new Date();
  const item = await ManufacturingCapability.create(payload);
  return res.apiSuccess(item, "Manufacturing capability created");
};

export const update = async (req, res) => {
  const payload = sanitizePayload(req.body);
  if (payload.status === "published" && !payload.publishedAt)
    payload.publishedAt = new Date();
  const item = await ManufacturingCapability.findByIdAndUpdate(
    req.params.id,
    payload,
    { new: true, runValidators: true },
  );
  if (!item)
    throw { status: 404, message: "Manufacturing capability not found" };
  return res.apiSuccess(item, "Manufacturing capability updated");
};

export const publish = async (req, res) => {
  const item = await ManufacturingCapability.findByIdAndUpdate(
    req.params.id,
    { status: "published", publishedAt: new Date() },
    { new: true, runValidators: true },
  );
  if (!item)
    throw { status: 404, message: "Manufacturing capability not found" };
  return res.apiSuccess(item, "Manufacturing capability published");
};

export const unpublish = async (req, res) => {
  const item = await ManufacturingCapability.findByIdAndUpdate(
    req.params.id,
    { status: "draft" },
    { new: true, runValidators: true },
  );
  if (!item)
    throw { status: 404, message: "Manufacturing capability not found" };
  return res.apiSuccess(item, "Manufacturing capability moved to draft");
};

export const archive = async (req, res) => {
  const item = await ManufacturingCapability.findByIdAndUpdate(
    req.params.id,
    { status: "archived" },
    { new: true, runValidators: true },
  );
  if (!item)
    throw { status: 404, message: "Manufacturing capability not found" };
  return res.apiSuccess(item, "Manufacturing capability archived");
};

export const reorder = async (req, res) => {
  if (!Array.isArray(req.body?.items))
    throw { status: 400, message: "items array is required" };
  await Promise.all(
    req.body.items.map(({ id, displayOrder }) =>
      ManufacturingCapability.findByIdAndUpdate(
        id,
        { displayOrder },
        { runValidators: true },
      ),
    ),
  );
  return res.apiSuccess(
    { reordered: req.body.items.length },
    "Manufacturing capability order updated",
  );
};

export const remove = async (req, res) => {
  const item = await ManufacturingCapability.findByIdAndDelete(req.params.id);
  if (!item)
    throw { status: 404, message: "Manufacturing capability not found" };
  return res.apiSuccess(
    { id: req.params.id },
    "Manufacturing capability deleted",
  );
};
