import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import * as intakeController from "../controllers/intakeController.js";

const router = Router();

router.post("/analyze", requireAuth, intakeController.analyze);
router.post("/confirm-amber", requireAuth, intakeController.confirmAmber);

export default router;
