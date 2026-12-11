import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import multer from "multer";

export const MAX_FILES = 5;
export const MAX_FILE_SIZE = 50 * 1024 * 1024;
export const MAX_TOTAL_SIZE = 250 * 1024 * 1024;

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => {
      if (!req.tempUploadDirectory) {
        req.tempUploadDirectory = fs.mkdtempSync(
          path.join(os.tmpdir(), "polyrib-drawings-"),
        );
      }
      callback(null, req.tempUploadDirectory);
    },
    filename: (req, file, callback) => {
      callback(
        null,
        `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`,
      );
    },
  }),
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_FILES,
    fields: 20,
  },
});

const fieldsMiddleware = upload.fields([
  { name: "drawings", maxCount: MAX_FILES },
]);

export const drawingUpload = (req, res, next) => {
  fieldsMiddleware(req, res, (error) => {
    if (!error) {
      const files = req.files?.drawings || [];
      const totalSize = files.reduce((sum, file) => sum + file.size, 0);
      if (totalSize > MAX_TOTAL_SIZE) {
        if (req.tempUploadDirectory) {
          fs.rmSync(req.tempUploadDirectory, { recursive: true, force: true });
          delete req.tempUploadDirectory;
        }
        const sizeError = new Error("Total upload size must not exceed 250 MB");
        sizeError.statusCode = 413;
        return next(sizeError);
      }
      return next();
    }
    if (req.tempUploadDirectory) {
      fs.rmSync(req.tempUploadDirectory, { recursive: true, force: true });
    }
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        error.statusCode = 413;
        error.message = "One or more files exceed the maximum size of 50 MB";
      } else if (error.code === "LIMIT_FILE_COUNT") {
        error.statusCode = 413;
        error.message = "No more than 5 drawing files are allowed";
      } else if (error.code === "LIMIT_UNEXPECTED_FILE") {
        error.statusCode = 400;
        error.message = "Unexpected file field";
      } else {
        error.statusCode = 400;
        error.message = "Malformed multipart upload";
      }
    }
    next(error);
  });
};

export const rejectDrawingHoneypot = (req, res, next) => {
  const populated =
    (typeof req.body?.honeypot === "string" && req.body.honeypot.trim()) ||
    (typeof req.body?.faxNumber === "string" && req.body.faxNumber.trim());
  if (!populated) return next();

  if (req.tempUploadDirectory) {
    fs.rmSync(req.tempUploadDirectory, { recursive: true, force: true });
  }
  const error = new Error("Submission rejected");
  error.statusCode = 400;
  next(error);
};
