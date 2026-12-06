import cloudinary from "../../config/cloudinary.js";
export const SECURE_BROCHURE_FOLDER = "polyrib/secure-brochures";

const validResourceTypes = new Set(["image", "video", "raw"]);
const validDeliveryTypes = new Set(["upload", "authenticated"]);

const normalizeResourceType = (resourceType) => {
  if (!resourceType || !validResourceTypes.has(resourceType)) {
    throw new Error(
      `Unsupported Cloudinary resource type: ${resourceType}. Expected one of: image, video, raw.`,
    );
  }

  return resourceType;
};

const normalizeDeliveryType = (deliveryType) => {
  if (!deliveryType || !validDeliveryTypes.has(deliveryType)) {
    throw new Error(
      `Unsupported Cloudinary delivery type: ${deliveryType}. Expected one of: upload, authenticated.`,
    );
  }

  return deliveryType;
};

export const uploadAsset = async ({
  filePath,
  folder,
  publicId,
  resourceType = "image",
  type = "upload",
  deliveryType = type,
  overwrite = true,
  invalidate = false,
}) => {
  if (!filePath || typeof filePath !== "string") {
    throw new Error("filePath is required for Cloudinary upload");
  }

  if (!folder || typeof folder !== "string") {
    throw new Error("folder is required for Cloudinary upload");
  }

  if (!publicId || typeof publicId !== "string") {
    throw new Error("publicId is required for Cloudinary upload");
  }

  const normalizedResourceType = normalizeResourceType(resourceType);
  const normalizedDeliveryType = normalizeDeliveryType(deliveryType ?? type);

  return cloudinary.uploader.upload(filePath, {
    folder,
    public_id: publicId,
    resource_type: normalizedResourceType,
    type: normalizedDeliveryType,
    overwrite,
    invalidate,
  });
};

export const getBrochureFilename = (productName) => {
  if (typeof productName !== "string" || !productName.trim()) {
    throw new Error("A product name is required to generate a brochure filename");
  }

  const withoutExtension = productName.trim().replace(/\.pdf$/i, "");
  const normalized = withoutExtension
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!normalized) {
    throw new Error("Product name does not contain a valid filename component");
  }

  return `${normalized}.pdf`;
};

export const uploadSecureBrochure = async ({ filePath, productName }) => {
  if (!filePath || typeof filePath !== "string") {
    throw new Error("filePath is required for secure brochure upload");
  }

  const brochureFilename = getBrochureFilename(productName);
  const result = await cloudinary.uploader.upload(filePath, {
    folder: SECURE_BROCHURE_FOLDER,
    public_id: brochureFilename,
    resource_type: "raw",
    type: "authenticated",
    overwrite: true,
    invalidate: true,
    unique_filename: false,
    use_filename: false,
  });

  const returnedPublicId =
    typeof result?.public_id === "string" ? result.public_id.trim() : "";
  const expectedPublicId = `${SECURE_BROCHURE_FOLDER}/${brochureFilename}`;

  if (
    !returnedPublicId ||
    returnedPublicId !== expectedPublicId ||
    returnedPublicId.includes("..")
  ) {
    if (
      returnedPublicId &&
      returnedPublicId.startsWith(`${SECURE_BROCHURE_FOLDER}/`) &&
      !returnedPublicId.includes("..")
    ) {
      await deleteAuthenticatedRawAsset(returnedPublicId).catch(() => {});
    }
    throw new Error(
      "Cloudinary returned an invalid public ID for the secure brochure",
    );
  }

  if (result.resource_type !== "raw" || result.type !== "authenticated") {
    await deleteAuthenticatedRawAsset(returnedPublicId);
    throw new Error(
      "Cloudinary did not create the brochure as an authenticated raw asset",
    );
  }

  return result;
};

export const deleteAuthenticatedRawAsset = async (publicId) => {
  if (
    !publicId ||
    typeof publicId !== "string" ||
    !publicId.startsWith(`${SECURE_BROCHURE_FOLDER}/`) ||
    publicId.includes("..")
  ) {
    throw new Error("Invalid secure brochure public ID");
  }

  return cloudinary.uploader.destroy(publicId, {
    resource_type: "raw",
    type: "authenticated",
    invalidate: true,
  });
};

export default {
  uploadAsset,
  getBrochureFilename,
  uploadSecureBrochure,
  deleteAuthenticatedRawAsset,
};
