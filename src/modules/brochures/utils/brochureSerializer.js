export const serializeBrochure = (doc, associatedProductCount = 0) => {
  if (!doc) return null;
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    description: doc.description || "",
    originalFilename: doc.originalFilename || "",
    format: doc.format || "pdf",
    bytes: doc.bytes || 0,
    uploadedAt: doc.uploadedAt || null,
    isActive: doc.isActive !== false,
    associatedProductCount,
    replacementHistory: doc.replacementHistory || [],
    previewUrl: doc.previewUrl || "",
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
};
