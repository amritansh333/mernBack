export const serializeBrochure = (doc, associatedProductCount = 0) => {
  if (!doc) return null;
  return {
    id: String(doc._id),
    _id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    description: doc.description || "",
    provider: doc.provider || "cloudinary",
    publicId: doc.publicId || "",
    resourceType: doc.resourceType || "raw",
    deliveryType: doc.deliveryType || "authenticated",
    originalFilename: doc.originalFilename || "",
    format: doc.format || "pdf",
    bytes: doc.bytes || 0,
    uploadedAt: doc.uploadedAt || null,
    isActive: doc.isActive !== false,
    associatedProductCount,
    sha256: doc.sha256 || "",
    replacementHistory: Array.isArray(doc.replacementHistory)
      ? doc.replacementHistory.map((entry) => ({
          publicId: entry.publicId || "",
          originalFilename: entry.originalFilename || "",
          bytes: entry.bytes || 0,
          sha256: entry.sha256 || "",
          replacedAt: entry.replacedAt || null,
          replacedBy: entry.replacedBy || "",
        }))
      : [],
    previewPublicId: doc.previewPublicId || "",
    previewUrl: doc.previewUrl || "",
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    __v: typeof doc.__v === "number" ? doc.__v : 0,
  };
};
