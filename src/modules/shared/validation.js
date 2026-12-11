export const normalizePhone = (value) =>
  typeof value === "string" ? value.replace(/[^\d]/g, "") : "";

export const normalizeEmail = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

export const isMeaningfulText = (value, min = 1) =>
  typeof value === "string" &&
  value.trim().length >= min &&
  /[\p{L}\p{N}]/u.test(value);

export const validateFullName = (value) =>
  typeof value === "string" && /^[\p{L}\p{M} .'-]{2,100}$/u.test(value.trim());

export const validateEmail = (value) =>
  typeof value === "string" &&
  value.trim().length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const validatePhone = (value) => {
  const digits = normalizePhone(value);
  return digits.length >= 7 && digits.length <= 15;
};
