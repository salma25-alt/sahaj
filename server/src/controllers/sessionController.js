import * as lifecycleService from "../services/sessionLifecycleService.js";
import * as chatInboxService from "../services/chatInboxService.js";
import { notifySessionEnded, notifySupportRequest } from "../sockets/chatSocket.js";
import * as aiWarmupService from "../services/aiWarmupService.js";
import { getPeakHoursStatus } from "../services/peakHoursService.js";
import * as matchService from "../services/matchService.js";

export function peakHours(req, res) {
  res.status(200).json(getPeakHoursStatus());
}

export async function requestMatch(req, res, next) {
  try {
    const { intakeId } = req.body || {};
    const result = await matchService.requestMatch({
      seekerId: req.userId,
      intakeId,
    });
    const matchedId = result?.session?.id || result?.session?._id;
    if (result?.matched && matchedId) {
      void notifySupportRequest(matchedId, "matched");
    }
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function contextCard(req, res, next) {
  try {
    const { action, editedSummary, editedIntent } = req.body || {};
    const result = await matchService.decideContextCard({
      userId: req.userId,
      sessionId: req.params.sessionId,
      action,
      editedSummary,
      editedIntent,
    });
    if (result?.session?.status === "active") {
      void notifySupportRequest(req.params.sessionId, "activated");
    }
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function currentSession(req, res, next) {
  try {
    const result = await matchService.getCurrentSession(req.userId);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function listChats(req, res, next) {
  try {
    res.status(200).json(await chatInboxService.listUserChats(req.userId));
  } catch (err) {
    next(err);
  }
}

export async function getChatMessages(req, res, next) {
  try {
    res.status(200).json(
      await chatInboxService.getChatThread({
        sessionId: req.params.sessionId,
        userId: req.userId,
      })
    );
  } catch (err) {
    next(err);
  }
}

export async function markChatRead(req, res, next) {
  try {
    res.status(200).json(
      await chatInboxService.markChatRead({
        sessionId: req.params.sessionId,
        userId: req.userId,
      })
    );
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const result = await matchService.getSessionById({
      userId: req.userId,
      sessionId: req.params.sessionId,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function warmupMessage(req, res, next) {
  try {
    const { text, history } = req.body || {};
    const result = await aiWarmupService.sendWarmupMessage({
      userId: req.userId,
      sessionId: req.params.sessionId,
      text,
      history,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function cancel(req, res, next) {
  try {
    const result = await matchService.cancelSession({
      userId: req.userId,
      sessionId: req.params.sessionId,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function metrics(req, res, next) {
  try {
    res.status(200).json(await lifecycleService.getImpactStats());
  } catch (err) { next(err); }
}

export async function endSession(req, res, next) {
  try {
    const result = await lifecycleService.endAndWipeSession({
      sessionId: req.params.sessionId,
      reason: req.body?.reason || "completed",
      actorUserId: req.userId,
      requireParticipant: true,
    });
    if (!result.alreadyEnded) notifySessionEnded(req.params.sessionId, result);
    res.status(200).json(result);
  } catch (err) { next(err); }
}

export async function feedback(req, res, next) {
  try {
    const result = await lifecycleService.submitStressFeedback({
      sessionId: req.params.sessionId,
      userId: req.userId,
      stressAfter: req.body?.stressAfter,
      listenerRating: req.body?.listenerRating,
    });
    res.status(200).json(result);
  } catch (err) { next(err); }
}

export async function report(req, res, next) {
  try {
    const result = await lifecycleService.reportListener({
      sessionId: req.params.sessionId,
      reporterId: req.userId,
      reasonCode: req.body?.reasonCode,
      switchNow: req.body?.switchNow !== false,
    });
    if (result.endResult && !result.endResult.alreadyEnded) {
      notifySessionEnded(req.params.sessionId, result.endResult);
    }
    res.status(200).json(result);
  } catch (err) { next(err); }
}

export async function messageCount(req, res, next) {
  try {
    res.status(200).json(await lifecycleService.getSessionMessageCount({
      sessionId: req.params.sessionId,
      userId: req.userId,
    }));
  } catch (err) { next(err); }
}


export async function listAvailablePeers(req, res, next) {
  try {
    const result = await matchService.listAvailablePeers({
      seekerId: req.userId,
      intakeId: req.query.intakeId || null,
      topic: req.query.topic || null,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function selectPeer(req, res, next) {
  try {
    const { intakeId, targetType, targetUserId } = req.body || {};
    const result = await matchService.selectPeerForIntake({
      seekerId: req.userId,
      intakeId,
      targetType,
      targetUserId,
    });
    const matchedId = result?.session?.id || result?.session?._id;
    if (result?.matched && matchedId && !result?.reused) {
      void notifySupportRequest(matchedId, "matched");
    }
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
