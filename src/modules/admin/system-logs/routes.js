import express from "express";
import asyncHandler from "../../../middleware/asyncHandler.js";
import * as controller from "./controller.js";
import { adminResponse } from "../common/middleware/adminResponse.js";

const router = express.Router();
router.use(adminResponse);

router.get("/", asyncHandler(controller.listLogs));
router.get("/:id", asyncHandler(controller.getLog));
router.delete("/:id", asyncHandler(controller.deleteLog));

export default router;
