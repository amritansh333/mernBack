import * as service from "../services/drawingRequestService.js";

import logger from "../../../config/logger.js";

export const createDrawingRequest = async (req, res) => {
  const correlationId =
    req.drawingRequestCorrelationId || req.get("x-correlation-id") || undefined;
  try {
    const drawingRequest = await service.createDrawingRequest({
      fullName: req.body?.fullName,
      company: req.body?.company,
      email: req.body?.email,
      phone: req.body?.phone,
      notes: req.body?.notes,
      honeypot: req.body?.honeypot,
      faxNumber: req.body?.faxNumber,
      files: req.files?.drawings || [],
      bodyFields: req.body || {},
      tempUploadDirectory: req.tempUploadDirectory,
      idempotencyKey: req.get("idempotency-key"),
      correlationId,
    });
    return res.status(201).json({
      success: true,
      drawingRequestId: drawingRequest._id,
      message: "Drawing request submitted successfully",
    });
  } catch (error) {
    if (error?.statusCode) {
      logger.warn(
        {
          correlationId,
          stage: "http-response",
          statusCode: error.statusCode,
          sanitizedErrorCode:
            error.code || error.name || "DRAWING_REQUEST_VALIDATION_ERROR",
        },
        "Drawing request returned client error",
      );
      return res.status(error.statusCode).json({
        success: false,
        message: error.message || "Validation failed",
        ...(Array.isArray(error.errors) ? { errors: error.errors } : {}),
      });
    }
    logger.error(
      {
        correlationId,
        stage: "http-response",
        statusCode: 500,
        sanitizedErrorCode:
          error?.code || error?.name || "DRAWING_REQUEST_SERVER_ERROR",
      },
      "Drawing request returned server error",
    );
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export default { createDrawingRequest };
