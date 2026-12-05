import { Router } from "express";
import {
  listManufacturingCapabilities,
  getManufacturingCapability,
} from "../controllers/manufacturingCapabilityController.js";

const router = Router();
router.get("/", listManufacturingCapabilities);
router.get("/:slug", getManufacturingCapability);

export default router;
