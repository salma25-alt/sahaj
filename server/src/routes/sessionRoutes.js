import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import * as sessionController from "../controllers/sessionController.js";
import * as reviewController from "../controllers/reviewController.js";

const router = Router();

router.get("/peak-hours", sessionController.peakHours);
router.get("/metrics", sessionController.metrics);
router.get("/chats", requireAuth, sessionController.listChats);
router.get("/current", requireAuth, sessionController.currentSession);
router.get("/available-peers", requireAuth, sessionController.listAvailablePeers);
router.post("/select-peer", requireAuth, sessionController.selectPeer);
router.post("/request-match", requireAuth, sessionController.requestMatch);
router.post(
  "/:sessionId/context-card",
  requireAuth,
  sessionController.contextCard
);
router.post("/:sessionId/warmup-message", requireAuth, sessionController.warmupMessage);
router.post("/:sessionId/cancel", requireAuth, sessionController.cancel);
router.post("/:sessionId/end", requireAuth, sessionController.endSession);
router.post("/:sessionId/feedback", requireAuth, sessionController.feedback);
router.post("/:sessionId/report", requireAuth, sessionController.report);
router.get("/:sessionId/messages", requireAuth, sessionController.getChatMessages);
router.post("/:sessionId/read", requireAuth, sessionController.markChatRead);
router.get("/:sessionId/messages/count", requireAuth, sessionController.messageCount);
router.get("/:sessionId/review", requireAuth, reviewController.getMyReview);
router.post("/:sessionId/review", requireAuth, reviewController.upsertReview);
router.get("/:sessionId", requireAuth, sessionController.getById);

export default router;
