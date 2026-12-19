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
      brochureId && typeof brochureId === "object" && brochureId.name
        ? { name: brochureId.name, description: brochureId.description || "" }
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
