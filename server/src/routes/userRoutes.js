import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import * as userController from "../controllers/userController.js";
import * as peerController from "../controllers/peerController.js";

const router = Router();

router.get("/listener-quiz", requireAuth, userController.getListenerQuiz);
router.post("/listener-quiz/submit", requireAuth, userController.postListenerQuiz);
router.patch("/live-mode", requireAuth, userController.patchLiveMode);
router.get("/listener-badge", requireAuth, userController.listenerBadge);
router.get("/peer/:userId", requireAuth, peerController.getPeerProfile);

router.patch("/profile", requireAuth, userController.patchProfile);
router.post("/email/request-otp", requireAuth, userController.postEmailChangeRequest);
router.post("/email/verify", requireAuth, userController.postEmailChangeVerify);

export default router;
