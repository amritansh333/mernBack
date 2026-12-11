import Enquiry from "../models/Enquiry.js";
import { validateEnquiryPayload } from "../validators/enquiryValidator.js";
import crypto from "crypto";
import env from "../../../config/env.js";

export async function createEnquiry(body, idempotencyKey) {
  const payload = validateEnquiryPayload(body);
  const duplicateFingerprint = createEnquiryFingerprint(
    payload,
    idempotencyKey,
  );
  const recentWindow = {
    $gte: new Date(Date.now() - env.duplicateSubmissionWindowMs),
  };
  const recentDuplicate = await Enquiry.findOne({
    createdAt: recentWindow,
    $or: [
      { duplicateFingerprint },
      {
        email: payload.email,
        phone: payload.phone,
        fullName: payload.fullName,
        company: payload.company,
        requirement: payload.requirement,
      },
    ],
  }).lean();
  if (recentDuplicate) {
    const error = new Error("Duplicate enquiry submitted recently");
    error.statusCode = 409;
    throw error;
  }
  return Enquiry.create({ ...payload, duplicateFingerprint });
}

function createEnquiryFingerprint(payload, idempotencyKey) {
  if (typeof idempotencyKey === "string" && idempotencyKey.trim()) {
    return crypto
      .createHash("sha256")
      .update(`idempotency:${idempotencyKey.trim()}`)
      .digest("hex");
  }
  const normalized = {
    email: payload.email,
    phone: payload.phone,
    fullName: payload.fullName.trim().toLowerCase(),
    company: payload.company.trim().toLowerCase(),
    requirement: payload.requirement.trim().toLowerCase().replace(/\s+/g, " "),
    products: [...payload.selectedProducts]
      .map((value) => value.trim().toLowerCase())
      .sort(),
  };
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex");
}
