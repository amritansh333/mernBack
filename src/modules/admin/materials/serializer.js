export const serializeMaterial = (doc) => {
  if (!doc) return null;
  const seo = doc.seo || {};
  return {
    ...doc,
    id: doc.id ?? doc._id,
    _id: doc._id,
    brand: doc.brand ?? "",
    name: doc.name ?? "",
    title: doc.title ?? doc.name ?? "",
    slug: doc.slug ?? "",
    colour: doc.colour ?? "",
    tagline: doc.tagline ?? "",
    desc: Array.isArray(doc.desc) ? doc.desc : [],
    keyProperties: Array.isArray(doc.keyProperties) ? doc.keyProperties : [],
    maxTemp: doc.maxTemp ?? "",
    minTemp: doc.minTemp ?? "",
    order: doc.order ?? 0,
    path: doc.path ?? (doc.slug ? `/materials/${doc.slug}` : ""),
    description: doc.description ?? "",
    seo: {
      metaTitle: seo.metaTitle ?? "",
      metaDescription: seo.metaDescription ?? "",
      keywords: Array.isArray(seo.keywords) ? seo.keywords : [],
      canonicalPath: seo.canonicalPath ?? "",
      ogTitle: seo.ogTitle ?? "",
      ogDescription: seo.ogDescription ?? "",
      ogImage: seo.ogImage ?? "",
      ogType: seo.ogType ?? "website",
      twitterCard: seo.twitterCard ?? "summary_large_image",
      twitterTitle: seo.twitterTitle ?? "",
      twitterDescription: seo.twitterDescription ?? "",
      twitterImage: seo.twitterImage ?? "",
    },
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
};

export const serializeList = (docs) =>
  Array.isArray(docs) ? docs.map(serializeMaterial) : [];

export default { serializeMaterial, serializeList };
