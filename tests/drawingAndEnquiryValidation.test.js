import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import JSZip from "jszip";
import { validateEnquiryPayload } from "../src/modules/enquiries/validators/enquiryValidator.js";
import { validateDrawingFile } from "../src/modules/drawingRequests/validators/drawingRequestValidator.js";

test("enquiry validator accepts a valid public payload", () => {
  const payload = validateEnquiryPayload({
    fullName: "Test Customer",
    company: "Test Company",
    email: "Test@Example.com",
    phone: "+91 9876543210",
    selectedProducts: ["Thermoplastics"],
    requirement: "Need a quotation",
    honeypot: "",
  });
  assert.equal(payload.email, "test@example.com");
  assert.deepEqual(payload.selectedProducts, ["Thermoplastics"]);
});

test("enquiry validator rejects admin-only fields and honeypots", () => {
  assert.throws(() => validateEnquiryPayload({ status: "Closed" }), /Unexpected fields/);
  assert.throws(() => validateEnquiryPayload({
    fullName: "Test Customer",
    company: "Test Company",
    email: "test@example.com",
    phone: "9876543210",
    requirement: "Test",
    honeypot: "bot",
  }), /Submission rejected/);
  assert.throws(() => validateEnquiryPayload({
    fullName: "Test Customer",
    company: "Test Company",
    email: "test@example.com",
    phone: "9876543210",
    requirement: "Test",
    faxNumber: "bot",
  }), /Submission rejected/);
});

test("drawing validator accepts actual PDF, PNG, JPEG, and DOCX content", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage([100, 100]);
  const pdfBuffer = await pdf.save();

  const pngBuffer = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#fff" } }).png().toBuffer();
  const jpegBuffer = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#fff" } }).jpeg().toBuffer();

  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>');
  zip.file("word/document.xml", '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"></w:document>');
  zip.file("word/_rels/document.xml.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>');
  const docxBuffer = await zip.generateAsync({ type: "nodebuffer" });

  for (const [name, buffer] of [
    ["drawing.pdf", pdfBuffer],
    ["drawing.png", pngBuffer],
    ["drawing.jpg", jpegBuffer],
    ["drawing.docx", docxBuffer],
  ]) {
    const result = await validateDrawingFile({ originalname: name, buffer, size: buffer.length });
    assert.equal(result.fileSize, buffer.length);
  }
});

test("drawing validator rejects renamed executable content and malformed images", async () => {
  await assert.rejects(
    validateDrawingFile({ originalname: "renamed.pdf", buffer: Buffer.from("MZ executable"), size: 13 }),
    /Malformed PDF/,
  );
  await assert.rejects(
    validateDrawingFile({ originalname: "renamed.png", buffer: Buffer.from("not an image"), size: 13 }),
    /Malformed PNG/,
  );
  await assert.rejects(
    validateDrawingFile({ originalname: "drawing.svg", buffer: Buffer.from("<svg></svg>"), size: 11 }),
    /Unsupported file type/,
  );
});

test("drawing validator accepts progressive and EXIF JPEG variations", async () => {
  const progressive = await sharp({
    create: { width: 16, height: 12, channels: 3, background: "#6ea6cc" },
  }).jpeg({ progressive: true }).withExif({ IFD0: { Make: "Test Camera", Model: "JPEG Variations" } }).toBuffer();

  const exif = await sharp({
    create: { width: 12, height: 16, channels: 3, background: "#d9a66a" },
  }).jpeg({ quality: 92 }).withExif({ IFD0: { Make: "Test Camera" } }).toBuffer();

  for (const [name, buffer] of [["progressive.jpeg", progressive], ["exif.jpg", exif]]) {
    const result = await validateDrawingFile({ originalname: name, buffer, size: buffer.length });
    assert.equal(result.detectedMimeType, "image/jpeg");
  }

  const truncated = exif.subarray(0, exif.length - 2);
  await assert.rejects(
    validateDrawingFile({ originalname: "truncated.jpg", buffer: truncated, size: truncated.length }),
    /Corrupted or unsupported JPEG|Malformed JPEG/,
  );
});
