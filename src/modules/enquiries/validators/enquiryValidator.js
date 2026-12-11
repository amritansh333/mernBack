import {
  isMeaningfulText,
  normalizeEmail,
  normalizePhone,
  validateEmail,
  validateFullName,
  validatePhone,
} from "../../shared/validation.js";

export function validateEnquiryPayload(body) {
  const allowed = new Set([
    "fullName",
    "company",
    "email",
    "phone",
    "selectedProducts",
    "product",
    "requirement",
    "honeypot",
    "faxNumber",
  ]);
  const unexpected = Object.keys(body || {}).filter((key) => !allowed.has(key));
  if (unexpected.length > 0) {
    const error = new Error("Unexpected fields are not allowed");
    error.statusCode = 400;
    throw error;
  }
  if (
    (typeof body.honeypot === "string" && body.honeypot.trim()) ||
    (typeof body.faxNumber === "string" && body.faxNumber.trim())
  ) {
    const error = new Error("Submission rejected");
    error.statusCode = 400;
    throw error;
  }

  const payload = {
    fullName: String(body.fullName || "").trim(),
    company: String(body.company || "").trim(),
    email: normalizeEmail(body.email),
    phone: normalizePhone(body.phone),
    requirement: String(body.requirement || "").trim(),
  };
  payload.selectedProducts = Array.isArray(body.selectedProducts)
    ? body.selectedProducts
    : typeof body.product === "string" && body.product.trim()
      ? [body.product.trim()]
      : [];

  const errors = [];
  if (!validateFullName(payload.fullName))
    errors.push({
      field: "fullName",
      message: "Full name must be 2 to 100 valid characters",
    });
  if (!isMeaningfulText(payload.company, 1) || payload.company.length > 150)
    errors.push({
      field: "company",
      message:
        "Company must contain meaningful characters and be at most 150 characters",
    });
  if (!validateEmail(payload.email))
    errors.push({
      field: "email",
      message: "A valid email address is required",
    });
  if (!validatePhone(payload.phone))
    errors.push({
      field: "phone",
      message: "Phone must contain 7 to 15 digits",
    });
  if (payload.requirement.length < 1 || payload.requirement.length > 5000)
    errors.push({
      field: "requirement",
      message: "Requirement must be between 1 and 5000 characters",
    });
  if (
    !Array.isArray(payload.selectedProducts) ||
    payload.selectedProducts.length > 100 ||
    payload.selectedProducts.some(
      (value) => typeof value !== "string" || value.length > 500,
    )
  ) {
    errors.push({
      field: "selectedProducts",
      message: "Selected products are invalid",
    });
  }
  if (errors.length) {
    const error = new Error("Validation failed");
    error.statusCode = 422;
    error.errors = errors;
    throw error;
  }
  payload.selectedProducts = payload.selectedProducts
    .map((value) => value.trim())
    .filter(Boolean);
  return payload;
}
