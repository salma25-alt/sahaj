// src/routes/userRoutes.js
import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import * as userController from "../controllers/userController.js";

const router = Router();

router.get("/listener-quiz", requireAuth, userController.getListenerQuiz);
router.post("/listener-quiz/submit", requireAuth, userController.postListenerQuiz);

export default router;