import ManufacturingCapability from "../models/ManufacturingCapability.js";

const serialize = (item) => {
  const doc = item.toObject ? item.toObject() : item;
  if (doc.media)
    doc.media = [...doc.media].sort(
      (a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0),
    );
  return doc;
};

export const listManufacturingCapabilities = async (req, res, next) => {
  try {
    const items = await ManufacturingCapability.find({ status: "published" })
      .select("-__v")
      .sort({ displayOrder: 1, publishedAt: -1, createdAt: -1 });
    res
      .status(200)
      .json({
        success: true,
        message: "Manufacturing capabilities fetched",
        data: items.map(serialize),
      });
  } catch (error) {
    next(error);
  }
};

export const getManufacturingCapability = async (req, res, next) => {
  try {
    const item = await ManufacturingCapability.findOne({
      slug: req.params.slug,
      status: "published",
    }).select("-__v");
    if (!item)
      return res
        .status(404)
        .json({
          success: false,
          message: "Manufacturing capability not found",
        });
    res
      .status(200)
      .json({
        success: true,
        message: "Manufacturing capability fetched",
        data: serialize(item),
      });
  } catch (error) {
    next(error);
  }
};
