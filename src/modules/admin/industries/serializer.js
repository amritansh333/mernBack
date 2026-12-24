export const serializeIndustry = (doc) => {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  const seo = rest.seo || {};
  const orderedImages = Array.isArray(rest.images)
    ? [...rest.images].sort(
        (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0),
      )
    : [];
  const primaryImageId =
    rest.primaryImageId &&
    orderedImages.some((image) => image.id === rest.primaryImageId)
      ? rest.primaryImageId
      : orderedImages[0]?.id || null;
  const images = orderedImages.map((image) => ({
    id: image.id,
    pubId: image.pubId || null,
    filename: image.filename || "",
    url: image.url,
    alt: image.alt || "",
    format: image.format,
    mimeType: image.mimeType,
    size: image.size,
    width: image.width,
    height: image.height,
    order: Number(image.order) || 0,
    sortOrder: Number(image.sortOrder) || Number(image.order) || 0,
    isPrimary: String(image.id) === String(primaryImageId),
    createdAt: image.createdAt,
  }));
  return {
    ...rest,
    id: _id,
    seo: {
      metaTitle: seo.metaTitle || "",
      metaDescription: seo.metaDescription || "",
      keywords: Array.isArray(seo.keywords) ? seo.keywords : [],
      canonicalPath: seo.canonicalPath || "",
      ogTitle: seo.ogTitle || "",
      ogDescription: seo.ogDescription || "",
      ogImage: seo.ogImage || "",
      ogType: seo.ogType || "website",
      twitterCard: seo.twitterCard || "summary_large_image",
      twitterTitle: seo.twitterTitle || "",
      twitterDescription: seo.twitterDescription || "",
      twitterImage: seo.twitterImage || "",
    },
    images,
    primaryImageId,
  };
};

export const serializeList = (docs) =>
  Array.isArray(docs) ? docs.map(serializeIndustry) : [];

export default { serializeIndustry, serializeList };
