export const serializeCompatibilityImages = (doc, legacyFields = {}) => {
  const images = Array.isArray(doc?.images)
    ? [...doc.images]
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((image, index) => ({
          id: image.id,
          filename: image.filename,
          url: image.url,
          alt: image.alt || "",
          format: image.format,
          mimeType: image.mimeType,
          size: image.size,
          width: image.width,
          height: image.height,
          order: image.order,
          sortOrder: image.sortOrder ?? image.order,
          isPrimary: doc.primaryImageId
            ? image.id === doc.primaryImageId
            : index === 0,
          createdAt: image.createdAt,
        }))
    : [];

  if (images.length) {
    return {
      images,
      primaryImageId: doc.primaryImageId || images[0].id,
    };
  }

  const legacyImage =
    typeof legacyFields.image === "string" ? legacyFields.image.trim() : "";
  if (!legacyImage) return { images: [], primaryImageId: null };

  const formatMatch = legacyImage.match(/\.([^.?#]+)(?:[?#]|$)/);
  const formatRaw = (formatMatch?.[1] || "").toLowerCase();
  const format = ["jpg", "jpeg", "png", "webp"].includes(formatRaw)
    ? formatRaw
    : "jpg";
  const compatibilityId = "legacy-primary";
  return {
    images: [
      {
        id: compatibilityId,
        filename: legacyImage.split("/").pop() || "legacy-image",
        url: legacyImage,
        alt: "",
        format,
        mimeType:
          format === "png"
            ? "image/png"
            : format === "webp"
              ? "image/webp"
              : "image/jpeg",
        size: 0,
        width: 0,
        height: 0,
        order: 0,
        createdAt: null,
      },
    ],
    primaryImageId: compatibilityId,
  };
};
