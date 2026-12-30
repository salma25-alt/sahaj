import { ChatSession } from "../models/ChatSession.js";
import { IntakeCheck } from "../models/IntakeCheck.js";
import { User } from "../models/User.js";

const OPEN_STATUSES = ["awaiting_card_consent", "active", "ai_warmup"];
const OPEN_PEER_STATUSES = ["awaiting_card_consent", "active"];

export function findOpenSessionForUser(userId) {
  return ChatSession.findOne({
    $or: [{ seekerId: userId }, { listenerId: userId }],
    status: { $in: OPEN_STATUSES },
  })
    .sort({ updatedAt: -1 })
    .populate("seekerId listenerId", "anonymousAlias");
}

export function findOpenPeerSessionForUser(userId) {
  return ChatSession.findOne({
    mode: "peer_match",
    $or: [{ seekerId: userId }, { listenerId: userId }],
    status: { $in: OPEN_PEER_STATUSES },
  })
    .sort({ updatedAt: -1 })
    .populate("seekerId listenerId", "anonymousAlias");
}

export function findOpenPeerSessionsForSeeker(seekerId) {
  return ChatSession.find({
    mode: "peer_match",
    seekerId,
    status: { $in: OPEN_PEER_STATUSES },
  })
    .select("_id listenerId status")
    .lean();
}

export function findAiSessionForIntake({ seekerId, intakeId }) {
  return ChatSession.findOne({
    mode: "ai_warmup",
    seekerId,
    intakeId,
    endReason: { $nin: ["safety_escalation", "switched"] },
  })
    .sort({ updatedAt: -1 })
    .populate("seekerId listenerId", "anonymousAlias");
}

export function findOpenPeerSessionBetween(seekerId, listenerId) {
  return ChatSession.findOne({
    mode: "peer_match",
    seekerId,
    listenerId,
    status: { $in: OPEN_PEER_STATUSES },
  }).populate("seekerId listenerId", "anonymousAlias");
}

export function findSessionByIdPopulated(sessionId) {
  return ChatSession.findById(sessionId).populate(
    "seekerId listenerId",
    "anonymousAlias"
  );
}

export function findIntakeByIdForUser({ intakeId, userId }) {
  return IntakeCheck.findOne({
    _id: intakeId,
    userId,
    safetyTier: "green",
    status: { $in: ["ready_for_match", "green_confirmed"] },
  }).lean();
}

export function findGreenIntakeForSelection({ intakeId, userId }) {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return IntakeCheck.findOne({
    _id: intakeId,
    userId,
    safetyTier: "green",
    status: { $in: ["ready_for_match", "green_confirmed", "consumed"] },
    createdAt: { $gte: cutoff },
  }).lean();
}

export function consumeIntakeAtomic({ intakeId, userId }) {
  return IntakeCheck.findOneAndUpdate(
    {
      _id: intakeId,
      userId,
      safetyTier: "green",
      status: { $in: ["ready_for_match", "green_confirmed"] },
    },
    { $set: { status: "consumed" } },
    { returnDocument: "after" }
  );
}

export function releaseIntakeToReady(intakeId) {
  if (!intakeId) return Promise.resolve(null);
  return IntakeCheck.updateOne(
    { _id: intakeId, status: "consumed" },
    { $set: { status: "ready_for_match" } }
  );
}

export function findBusyListenerIds() {
  return ChatSession.distinct("listenerId", {
    listenerId: { $ne: null },
    status: { $in: OPEN_PEER_STATUSES },
  });
}

export function findBusyListenerIdsForOtherSeekers(seekerId) {
  return ChatSession.distinct("listenerId", {
    listenerId: { $ne: null },
    seekerId: { $ne: seekerId },
    status: { $in: OPEN_PEER_STATUSES },
  });
}

export function findEligibleListeners({
  excludeIds,
  language,
  requireExperienced,
}) {
  const now = new Date();
  const minActiveAt = new Date(Date.now() - 30 * 60 * 1000);

  const conditions = [
    { _id: { $nin: excludeIds } },
    { liveMode: "ready_to_listen" },
    { isOnline: true },
    { lastSeenAt: { $gte: minActiveAt } },
    { listenerQuizPassedAt: { $ne: null } },
    { $or: [{ cooldownUntil: null }, { cooldownUntil: { $lte: now } }] },
    { preferredLanguage: language },
  ];

  if (requireExperienced) {
    conditions.push({
      $or: [
        { completedListenerChats: { $gte: 3 } },
        { isTrustedListener: true },
      ],
    });
  }

  return User.find({ $and: conditions })
    .select(
      "anonymousAlias avatarId preferredLanguage ageBracket canSupportTopics openToGeneralListen completedListenerChats isTrustedListener lastSeenAt ratingAvg ratingCount"
    )
    .sort({ completedListenerChats: 1, lastSeenAt: -1 })
    .limit(25)
    .lean();
}

export function findAllAvailableListeners({ excludeIds }) {
  const now = new Date();
  return User.find({
    _id: { $nin: excludeIds },
    liveMode: "ready_to_listen",
    isOnline: true,
    listenerQuizPassedAt: { $ne: null },
    $or: [{ cooldownUntil: null }, { cooldownUntil: { $lte: now } }],
  })
    .select(
      "anonymousAlias avatarId preferredLanguage ageBracket canSupportTopics openToGeneralListen completedListenerChats isTrustedListener lastSeenAt ratingAvg ratingCount isOnline liveMode"
    )
    .sort({ isTrustedListener: -1, lastSeenAt: -1 })
    .limit(40)
    .lean();
}

export function createSession(data) {
  return ChatSession.create(data);
}

export function submitConsentCardAtomic({
  sessionId,
  seekerId,
  sharedContextCard,
  expiresAt,
}) {
  return ChatSession.findOneAndUpdate(
    {
      _id: sessionId,
      seekerId,
      status: "awaiting_card_consent",
    },
    {
      $set: {
        sharedContextCard,
        draftContextCard: null,
        consentDecisionAt: new Date(),
        status: "active",
        startedAt: new Date(),
        expiresAt,
      },
    },
    { returnDocument: "after" }
  ).populate("seekerId listenerId", "anonymousAlias");
}

export function escalateSessionAtomic({ sessionId, seekerId }) {
  return ChatSession.findOneAndUpdate(
    {
      _id: sessionId,
      seekerId,
      status: "awaiting_card_consent",
    },
    {
      $set: {
        status: "ended",
        endReason: "safety_escalation",
        endedAt: new Date(),
        draftContextCard: null,
      },
    },
    { returnDocument: "after" }
  );
}

export function escalateWarmupAtomic({ sessionId, seekerId }) {
  return ChatSession.findOneAndUpdate(
    { _id: sessionId, seekerId, status: "ai_warmup" },
    {
      $set: {
        status: "ended",
        endReason: "safety_escalation",
        endedAt: new Date(),
        draftContextCard: null,
      },
    },
    { returnDocument: "after" }
  );
}

export function deleteUnstartedAwaitingSession({ sessionId, userId }) {
  return ChatSession.findOneAndDelete({
    _id: sessionId,
    $or: [{ seekerId: userId }, { listenerId: userId }],
    status: "awaiting_card_consent",
    mode: "peer_match",
  });
}

export function cancelSessionAtomic({ sessionId, userId }) {
  return ChatSession.findOneAndUpdate(
    {
      _id: sessionId,
      $or: [{ seekerId: userId }, { listenerId: userId }],
      status: { $in: ["ai_warmup", "awaiting_card_consent"] },
    },
    {
      $set: {
        status: "cancelled",
        endReason: "cancelled",
        endedAt: new Date(),
        draftContextCard: null,
      },
    },
    { returnDocument: "after" }
  );
}
