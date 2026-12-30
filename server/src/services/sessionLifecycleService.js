import mongoose from "mongoose";
import { ChatSession } from "../models/ChatSession.js";
import { SafetyEvent } from "../models/SafetyEvent.js";
import { User } from "../models/User.js";
import { hashOpaqueId } from "./cryptoService.js";
import * as messageRepo from "../repositories/messageRepo.js";
import { getUniqueGoodListenerReviewCount } from "./reviewService.js";

const REPORT_REASONS = [
  "unsolicited_advice",
  "judgmental",
  "boundary_violation",
  "harassment",
  "other",
];

// Change GOOD_REVIEW_MIN_STARS to 5 if you want strictly 5-star reviews only
const GOOD_REVIEW_MIN_STARS = 4;
const CERTIFICATE_MILESTONES = [10, 20, 50];

const GROUNDING_MESSAGE =
  "Aaj khul kar baat karne ke liye shukriya — ek minute pause lo, gehri saans lo, ya paani piyo.";

function httpError(statusCode, message, extra = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  Object.assign(err, extra);
  return err;
}

function getIdString(field) {
  if (!field) return null;
  return field._id ? field._id.toString() : field.toString();
}

async function getUniqueGoodReviewCount(listenerId) {
  return getUniqueGoodListenerReviewCount(listenerId);
}

function getMilestoneMeta(positiveReviewUsers) {
  const unlockedMilestones = CERTIFICATE_MILESTONES.filter(
    (m) => positiveReviewUsers >= m
  );
  const certificateMilestone =
    unlockedMilestones.length > 0
      ? unlockedMilestones[unlockedMilestones.length - 1]
      : 0;
  const nextMilestone =
    CERTIFICATE_MILESTONES.find((m) => positiveReviewUsers < m) || null;

  return {
    positiveReviewUsers,
    goodReviewMinStars: GOOD_REVIEW_MIN_STARS,
    milestones: CERTIFICATE_MILESTONES,
    unlockedMilestones,
    certificateMilestone,
    certificateUnlocked: certificateMilestone >= CERTIFICATE_MILESTONES[0],
    nextMilestone,
    certificateHeadline:
      certificateMilestone > 0
        ? `${certificateMilestone}+ users ki madad ki`
        : null,
  };
}

export async function endAndWipeSession({
  sessionId,
  reason = "completed",
  actorUserId = null,
  requireParticipant = false,
}) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }

  const allowedReasons = [
    "completed",
    "timer_expired",
    "user_left",
    "switched",
    "safety_escalation",
  ];
  const safeReason = allowedReasons.includes(reason) ? reason : "completed";

  const query = {
    _id: sessionId,
    status: { $in: ["active", "awaiting_card_consent", "ai_warmup"] },
  };
  if (requireParticipant && actorUserId) {
    query.$or = [{ seekerId: actorUserId }, { listenerId: actorUserId }];
  }

  const now = new Date();
  const ended = await ChatSession.findOneAndUpdate(
    query,
    {
      $set: {
        status: "ended",
        endReason: safeReason,
        endedAt: now,
        draftContextCard: null,
      },
    },
    { returnDocument: "after" }
  );

  if (!ended) {
    return { alreadyEnded: true, wipedCount: 0, groundingMessage: GROUNDING_MESSAGE };
  }

  const wipedCount = 0; // Option B: persistent chat history

  if (
    ended.mode === "peer_match" &&
    ended.listenerId &&
    ended.startedAt &&
    ["completed", "timer_expired"].includes(safeReason)
  ) {
    const elapsedSeconds = (now.getTime() - ended.startedAt.getTime()) / 1000;
    if (elapsedSeconds >= 30) {
      const earnedMinutes = Math.max(1, Math.min(35, Math.round(elapsedSeconds / 60)));
      await User.updateOne(
        { _id: ended.listenerId },
        {
          $inc: {
            completedListenerChats: 1,
            verifiedListeningMinutes: earnedMinutes,
          },
        }
      );
    }
  }

  return {
    alreadyEnded: false,
    sessionId: ended._id.toString(),
    endReason: safeReason,
    endedAt: now,
    wipedCount,
    groundingMessage: GROUNDING_MESSAGE,
  };
}

export async function submitStressFeedback({
  sessionId,
  userId,
  stressAfter,
  listenerRating = null,
}) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }
  if (!Number.isInteger(stressAfter) || stressAfter < 1 || stressAfter > 5) {
    throw httpError(400, "stressAfter must be an integer between 1 and 5.");
  }

  const parsedRating =
    listenerRating === undefined || listenerRating === null || listenerRating === ""
      ? null
      : Number(listenerRating);
  if (
    parsedRating !== null &&
    (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5)
  ) {
    throw httpError(400, "listenerRating must be an integer between 1 and 5.");
  }

  const updated = await ChatSession.findOneAndUpdate(
    {
      _id: sessionId,
      seekerId: userId,
      status: "ended",
      stressAfter: null,
    },
    { $set: { stressAfter } },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw httpError(
      404,
      "Ended session not found for feedback, or feedback already submitted."
    );
  }

  let listenerRatingSaved = null;
  let listenerRatingAvg = null;
  let listenerPositiveReviewUsers = null;
  let listenerCertificateMilestone = null;

  if (parsedRating !== null && updated.mode === "peer_match" && updated.listenerId) {
    await ChatSession.updateOne(
      { _id: updated._id },
      { $set: { listenerRating: parsedRating } }
    );

    const agg = await ChatSession.aggregate([
      {
        $match: {
          listenerId: updated.listenerId,
          listenerRating: { $gte: 1, $lte: 5 },
        },
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          sum: { $sum: "$listenerRating" },
          avg: { $avg: "$listenerRating" },
        },
      },
    ]);

    const stats = agg[0];
    if (stats && stats.count > 0) {
      listenerRatingAvg = Number(stats.avg.toFixed(1));
      await User.updateOne(
        { _id: updated.listenerId },
        {
          $set: {
            ratingSum: stats.sum,
            ratingCount: stats.count,
            ratingAvg: listenerRatingAvg,
          },
        }
      );
      listenerRatingSaved = parsedRating;
    }

    listenerPositiveReviewUsers = await getUniqueGoodReviewCount(updated.listenerId);
    listenerCertificateMilestone = getMilestoneMeta(listenerPositiveReviewUsers).certificateMilestone;
  }

  const totalSeekSessions = await ChatSession.countDocuments({
    seekerId: userId,
    status: "ended",
  });

  return {
    sessionId: updated._id.toString(),
    stressBefore: updated.stressBefore,
    stressAfter: updated.stressAfter,
    stressDelta: updated.stressBefore - updated.stressAfter,
    listenerRatingSaved,
    listenerRatingAvg,
    listenerPositiveReviewUsers,
    listenerCertificateMilestone,
    softListenerNudge:
      totalSeekSessions >= 2 && totalSeekSessions % 2 === 0
        ? "Kal kisi ki 10 min sunna chahoge? (Optional)"
        : null,
  };
}

export async function reportListener({
  sessionId,
  reporterId,
  reasonCode = "other",
  switchNow = true,
}) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }
  const safeReason = REPORT_REASONS.includes(reasonCode) ? reasonCode : "other";

  const session = await ChatSession.findById(sessionId);
  if (!session) throw httpError(404, "Session not found.");
  if (getIdString(session.seekerId) !== reporterId) {
    throw httpError(403, "Only the seeker can flag a listener.");
  }
  if (!session.listenerId) {
    throw httpError(400, "No peer listener is assigned to this session.");
  }

  const targetHash = hashOpaqueId(session.listenerId);

  try {
    await SafetyEvent.create({
      sessionId: session._id,
      source: "user_report",
      reasonCode: safeReason,
      severity: safeReason === "harassment" ? "high" : "medium",
      actionTaken: "flagged",
      targetHash,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw httpError(409, "You already reported this listener for this session.");
    }
    throw err;
  }

  const listener = await User.findByIdAndUpdate(
    session.listenerId,
    { $inc: { distinctFlaggedSessions: 1 } },
    { returnDocument: "after" }
  );

  let cooldownApplied = false;
  if (listener && listener.distinctFlaggedSessions % 2 === 0) {
    cooldownApplied = true;
    await User.updateOne(
      { _id: listener._id },
      {
        $set: {
          cooldownUntil: new Date(Date.now() + 24 * 60 * 60 * 1000),
          liveMode: "offline",
          isOnline: false,
        },
      }
    );
    await SafetyEvent.create({
      sessionId: session._id,
      source: "user_report",
      reasonCode: "TWO_SESSION_COOLDOWN",
      severity: "high",
      actionTaken: "cooldown",
      targetHash,
    });
  }

  let endResult = null;
  if (switchNow && session.status !== "ended") {
    endResult = await endAndWipeSession({
      sessionId,
      reason: "switched",
      actorUserId: reporterId,
      requireParticipant: true,
    });
  }

  return {
    reported: true,
    cooldownApplied,
    endResult,
  };
}

export async function getSessionMessageCount({ sessionId, userId }) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }
  const session = await ChatSession.findById(sessionId).select(
    "seekerId listenerId status messagesWipedAt"
  );
  if (!session) throw httpError(404, "Session not found.");
  const isParticipant =
    getIdString(session.seekerId) === userId ||
    getIdString(session.listenerId) === userId;
  if (!isParticipant) {
    throw httpError(403, "You do not have access to this session.");
  }
  const count = await messageRepo.countMessagesForSession(sessionId);
  return {
    sessionId,
    status: session.status,
    rawMessagesInDb: count,
    messagesWipedAt: session.messagesWipedAt,
  };
}

export async function getImpactStats() {
  const [
    totalSessions,
    endedSessions,
    feedbackAgg,
    quizPassedListeners,
    returningListeners,
    listeningMinutesAgg,
    safetyBySource,
    rawMessagesInDb,
  ] = await Promise.all([
    ChatSession.countDocuments({}),
    ChatSession.countDocuments({ status: "ended" }),
    ChatSession.aggregate([
      { $match: { status: "ended", stressAfter: { $ne: null } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          avgBefore: { $avg: "$stressBefore" },
          avgAfter: { $avg: "$stressAfter" },
          avgDelta: { $avg: { $subtract: ["$stressBefore", "$stressAfter"] } },
        },
      },
    ]),
    User.countDocuments({ listenerQuizPassedAt: { $ne: null } }),
    User.countDocuments({ completedListenerChats: { $gte: 2 } }),
    User.aggregate([
      { $group: { _id: null, total: { $sum: "$verifiedListeningMinutes" } } },
    ]),
    SafetyEvent.aggregate([{ $group: { _id: "$source", count: { $sum: 1 } } }]),
    messageRepo.countAllMessages(),
  ]);

  const fb = feedbackAgg[0] || { count: 0, avgBefore: 0, avgAfter: 0, avgDelta: 0 };
  const returnRate =
    quizPassedListeners > 0
      ? Math.round((returningListeners / quizPassedListeners) * 100)
      : 0;

  return {
    totalSessions,
    endedSessions,
    feedbackCount: fb.count,
    avgStressBefore: Number(fb.avgBefore.toFixed(2)),
    avgStressAfter: Number(fb.avgAfter.toFixed(2)),
    avgStressDelta: Number(fb.avgDelta.toFixed(2)),
    quizPassedListeners,
    returningListeners,
    listenerReturnRatePercent: returnRate,
    totalVerifiedListeningMinutes: listeningMinutesAgg[0]?.total || 0,
    rawMessagesInDb,
    safetyEventsBySource: Object.fromEntries(
      safetyBySource.map((item) => [item._id, item.count])
    ),
  };
}

export async function getListenerBadge(userId) {
  const user = await User.findById(userId).select(
    "anonymousAlias avatarId bio listenerQuizPassedAt completedListenerChats isTrustedListener verifiedListeningMinutes ratingAvg ratingCount"
  );
  if (!user) throw httpError(404, "User not found.");

  const positiveReviewUsers = await getUniqueGoodReviewCount(user._id);
  const milestoneMeta = getMilestoneMeta(positiveReviewUsers);

  return {
    anonymousAlias: user.anonymousAlias,
    avatarId: user.avatarId || "minimal_default",
    bio: user.bio || "",
    quizPassed: Boolean(user.listenerQuizPassedAt),
    completedListenerChats: user.completedListenerChats,
    verifiedListeningMinutes: user.verifiedListeningMinutes,
    ratingAvg:
      user.ratingCount > 0 && user.ratingAvg != null
        ? Number(user.ratingAvg.toFixed(1))
        : null,
    ratingCount: user.ratingCount || 0,
    ...milestoneMeta,
    tier:
      milestoneMeta.certificateMilestone > 0
        ? `${milestoneMeta.certificateMilestone}+ Users Helped`
        : user.listenerQuizPassedAt
          ? "Quiz-Ready Listener"
          : "Quiz Pending",
    disclaimer:
      "App-verified non-clinical peer support record based on unique user reviews (not a clinical or government certification).",
  };
}
