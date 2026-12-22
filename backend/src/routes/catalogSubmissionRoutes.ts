import express from "express";
import { CatalogSubmissionController } from "../controllers/CatalogSubmissionController";
import { requireAdmin } from "../middleware/requireAuth";
import { requireMutationHeader } from "../middleware/requireMutationHeader";

const router = express.Router();
const controller = new CatalogSubmissionController();
router.use(requireMutationHeader, requireAdmin);
router.get("/", (req, res) => controller.list(req, res));
router.post("/export", (req, res) => controller.export(req, res));
router.patch("/status", (req, res) => controller.setStatus(req, res));
export default router;
