export const serializeProduct = (doc) => {
  if (!doc) return null;
  const {
    _id,
    name,
    slug,
    experience,
    category,
    subCategory,
    brand,
    path,
    order,
    materials,
    industries,
    description,
    keyFeatures,
    applications,
    specifications,
    downloads,
    seo,
    isVisible,
    brochureId,
    machineComponentData,
    images,
    primaryImageId,
    createdAt,
    updatedAt,
  } = doc;

  return {
    id: _id,
    name,
    slug,
    experience,
    category,
    subCategory,
    brand,
    path,
    order,
    materials,
    industries,
    description,
    keyFeatures,
    applications,
    specifications,
    downloads,
    seo: seo || {},
    isVisible: isVisible !== undefined ? isVisible : true,
    brochureId: brochureId ? String(brochureId._id || brochureId) : null,
    brochureInfo:
      brochureId && typeof brochureId === "object"
        ? {
            id: String(brochureId._id || ""),
            name: brochureId.name || "",
            description: brochureId.description || "",
            slug: brochureId.slug || "",
            originalFilename: brochureId.originalFilename || "",
            format: brochureId.format || "",
            bytes: brochureId.bytes,
            previewUrl: brochureId.previewUrl || "",
            isActive: brochureId.isActive !== false,
            uploadedAt: brochureId.uploadedAt || null,
            createdAt: brochureId.createdAt || null,
            updatedAt: brochureId.updatedAt || null,
          }
        : null,
    hasBrochure: Boolean(
      brochureId && typeof brochureId === "object"
        ? brochureId.isActive !== false
        : brochureId,
    ),
    machineComponentData,
    images: Array.isArray(images)
      ? [...images].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      : [],
    primaryImageId: primaryImageId || null,
    createdAt,
    updatedAt,
  };
};

export const serializeList = (docs) =>
  Array.isArray(docs) ? docs.map(serializeProduct) : [];

export default { serializeProduct, serializeList };
