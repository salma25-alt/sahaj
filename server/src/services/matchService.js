import mongoose from "mongoose";
import {
  INTENTS,
  HELPLINE_RESOURCES,
  SAFE_TOPIC_IDS,
} from "../constants/domain.js";
import { AI_COMPANION_ALIAS } from "./aiWarmupService.js";
import { runFastPreFilter, checkSafetyTiers } from "./preFilterService.js";
import { getPeakHoursStatus } from "./peakHoursService.js";
import * as sessionRepo from "../repositories/sessionRepo.js";
import * as userRepo from "../repositories/userRepo.js";
import * as messageRepo from "../repositories/messageRepo.js";

const DEFAULT_SESSION_MINUTES = 25;

function httpError(statusCode, message, extra = {}) {
  const err = new Error(message);
  err.status = statusCode;
  err.statusCode = statusCode;
  Object.assign(err, extra);
  return err;
}

function getIdString(field) {
  if (!field) return null;
  return field._id ? field._id.toString() : field.toString();
}

function normalizeTopic(rawTopic) {
  const clean = String(rawTopic || "").trim();
  return clean && SAFE_TOPIC_IDS.includes(clean) ? clean : null;
}

function toPublicSession(session, viewerId) {
  const seekerId = getIdString(session.seekerId);
  const isSeeker = seekerId === String(viewerId);

  const base = {
    id: session._id.toString(),
    role: isSeeker ? "seeker" : "listener",
    mode: session.mode,
    status: session.status,
    matchTier: session.matchTier,
    intensity: session.intensity,
    partnerAlias: isSeeker
      ? session.listenerId?.anonymousAlias || null
      : session.seekerId?.anonymousAlias || null,
    sharedContextCard: session.sharedContextCard,
    startedAt: session.startedAt,
    expiresAt: session.expiresAt,
    extendedOnce: session.extendedOnce,
    endedAt: session.endedAt,
    endReason: session.endReason,
  };

  if (isSeeker) {
    base.stressBefore = session.stressBefore;
    if (session.status === "awaiting_card_consent") {
      base.draftContextCard = session.draftContextCard;
    }
  }

  return base;
}

function rankCandidates(candidates, intake, effectiveTopic, seekerAgeBracket) {
  return candidates
    .map((candidate) => {
      const topicList = Array.isArray(candidate.canSupportTopics)
        ? candidate.canSupportTopics
        : [];
      const topicMatch = effectiveTopic
        ? topicList.includes(effectiveTopic)
        : false;
      const sameAge =
        seekerAgeBracket && candidate.ageBracket === seekerAgeBracket;
      const langMatch = intake?.language
        ? candidate.preferredLanguage === intake.language
        : false;

      let tier = 4;
      let matchLabel = "Ready to listen";
      if (topicMatch && sameAge) {
        tier = 1;
        matchLabel = "Best match";
      } else if (topicMatch && candidate.isTrustedListener) {
        tier = 1;
        matchLabel = "Trusted listener";
      } else if (topicMatch) {
        tier = 2;
        matchLabel = "Topic match";
      } else if (langMatch) {
        tier = 3;
        matchLabel = "Same language";
      } else if (candidate.openToGeneralListen) {
        tier = 3;
        matchLabel = "Open to listen";
      }

      return { candidate, tier, matchLabel, langMatch };
    })
    .sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (a.langMatch !== b.langMatch) return a.langMatch ? -1 : 1;
      return (
        (a.candidate.completedListenerChats || 0) -
        (b.candidate.completedListenerChats || 0)
      );
    });
}

function buildAiPeerCard(intake, existingAi = null, effectiveTopic = null) {
  return {
    id: "ai_companion",
    type: "ai",
    isAi: true,
    alias: AI_COMPANION_ALIAS,
    avatarId: "soft_cloud",
    isOnline: true,
    liveMode: "ai_companion",
    matchTier: 0,
    matchLabel: "Instant reply · 24×7",
    preferredLanguage: intake?.language || "hinglish",
    canSupportTopics: effectiveTopic ? [effectiveTopic] : [],
    completedListenerChats: null,
    ratingAvg: null,
    ratingCount: 0,
    isTrustedListener: true,
    existingSessionId: existingAi ? existingAi._id.toString() : null,
    existingSessionStatus: existingAi ? existingAi.status : null,
  };
}

export async function listAvailablePeers({ seekerId, intakeId, topic }) {
  const seeker = await userRepo.findUserById(seekerId);
  if (!seeker) throw httpError(404, "User not found.");

  let intake = null;
  if (intakeId && mongoose.isValidObjectId(intakeId)) {
    intake = await sessionRepo.findGreenIntakeForSelection({
      intakeId,
      userId: seekerId,
    });
  }

  const effectiveTopic = normalizeTopic(topic) || normalizeTopic(intake?.topic);
  const peakStatus = getPeakHoursStatus();

  const [busyOtherListenerIds, myOpenPeerSessions, existingAi] =
    await Promise.all([
      sessionRepo.findBusyListenerIdsForOtherSeekers(seekerId),
      sessionRepo.findOpenPeerSessionsForSeeker(seekerId),
      intake
        ? sessionRepo.findAiSessionForIntake({ seekerId, intakeId: intake._id })
        : Promise.resolve(null),
    ]);

  const myPeerSessionMap = new Map(
    myOpenPeerSessions.map((s) => [s.listenerId.toString(), s])
  );

  const excludeIds = [seekerId, ...busyOtherListenerIds];
  const allCandidates = await sessionRepo.findAllAvailableListeners({
    excludeIds,
  });

  // Strict topic filter: show ONLY listeners who can support this topic
  const matchingCandidates = effectiveTopic
    ? allCandidates.filter((candidate) => {
        const topics = Array.isArray(candidate.canSupportTopics)
          ? candidate.canSupportTopics
          : [];
        if (effectiveTopic === "general_vent") {
          return (
            topics.includes("general_vent") ||
            Boolean(candidate.openToGeneralListen)
          );
        }
        return topics.includes(effectiveTopic);
      })
    : allCandidates;

  const ranked = rankCandidates(
    matchingCandidates,
    intake,
    effectiveTopic,
    seeker.ageBracket
  );

  const peerCards = ranked.map(({ candidate, tier, matchLabel }) => {
    const cid = candidate._id.toString();
    const existing = myPeerSessionMap.get(cid) || null;
    const rawTopics = Array.isArray(candidate.canSupportTopics)
      ? candidate.canSupportTopics
      : [];
    const orderedTopics = effectiveTopic
      ? [
          ...rawTopics.filter((t) => t === effectiveTopic),
          ...rawTopics.filter((t) => t !== effectiveTopic),
        ]
      : rawTopics;

    return {
      id: cid,
      type: "peer",
      isAi: false,
      alias: candidate.anonymousAlias || "Anonymous peer",
      avatarId: candidate.avatarId || "minimal_default",
      isOnline: Boolean(candidate.isOnline),
      liveMode: candidate.liveMode || "ready_to_listen",
      matchTier: tier,
      matchLabel,
      preferredLanguage: candidate.preferredLanguage || "hinglish",
      canSupportTopics: orderedTopics,
      completedListenerChats: candidate.completedListenerChats || 0,
      ratingAvg:
        candidate.ratingCount > 0 && candidate.ratingAvg != null
          ? Number(candidate.ratingAvg.toFixed(1))
          : null,
      ratingCount: candidate.ratingCount || 0,
      isTrustedListener: Boolean(candidate.isTrustedListener),
      existingSessionId: existing ? existing._id.toString() : null,
      existingSessionStatus: existing ? existing.status : null,
    };
  });

  const aiCard = buildAiPeerCard(intake, existingAi, effectiveTopic);

  return {
    peakHours: peakStatus,
    topic: effectiveTopic,
    intake: intake
      ? {
          id: intake._id.toString(),
          topic: effectiveTopic || intake.topic,
          emotion: intake.emotion,
          language: intake.language,
          intent: intake.intent,
          intensity: intake.intensity,
          safeSummary: intake.safeSummary,
        }
      : null,
    onlineHumanCount: peerCards.length,
    peers: [...peerCards, aiCard],
    fetchedAt: new Date().toISOString(),
  };
}

export async function selectPeerForIntake({
  seekerId,
  intakeId,
  targetType,
  targetUserId,
}) {
  if (!mongoose.isValidObjectId(intakeId)) {
    throw httpError(400, "Valid intakeId is required.");
  }

  const mode =
    targetType === "ai" || targetUserId === "ai_companion" ? "ai" : "peer";

  const seeker = await userRepo.findUserById(seekerId);
  if (!seeker) throw httpError(404, "User not found.");

  const intake = await sessionRepo.findGreenIntakeForSelection({
    intakeId,
    userId: seekerId,
  });
  if (!intake) {
    throw httpError(
      400,
      "Yeh check-in expire ho chuka hai. Please Back karke ek naya check-in bhejein."
    );
  }

  const draftContextCard = {
    topic: intake.topic,
    emotion: intake.emotion,
    language: intake.language,
    intent: intake.intent,
    intensity: intake.intensity,
    safeSummary: intake.safeSummary,
    sharedType: null,
  };

  if (mode === "ai") {
    const existingAi = await sessionRepo.findAiSessionForIntake({
      seekerId,
      intakeId: intake._id,
    });
    if (existingAi) {
      return {
        matched: false,
        selected: "ai",
        reused: true,
        fallback: "ai_warmup",
        session: toPublicSession(existingAi, seekerId),
      };
    }

    const warmupSession = await sessionRepo.createSession({
      seekerId,
      listenerId: null,
      intakeId: intake._id,
      mode: "ai_warmup",
      status: "ai_warmup",
      matchTier: 0,
      intensity: intake.intensity,
      stressBefore: intake.stressBefore,
      draftContextCard,
    });

    return {
      matched: false,
      selected: "ai",
      fallback: "ai_warmup",
      session: toPublicSession(warmupSession, seekerId),
    };
  }

  if (!mongoose.isValidObjectId(targetUserId)) {
    throw httpError(400, "Valid listener selection is required.");
  }
  if (String(targetUserId) === String(seekerId)) {
    throw httpError(400, "You cannot select yourself.");
  }

  const existingBetween = await sessionRepo.findOpenPeerSessionBetween(
    seekerId,
    targetUserId
  );
  if (existingBetween) {
    return {
      matched: true,
      selected: "peer",
      reused: true,
      peakHours: getPeakHoursStatus(),
      session: toPublicSession(existingBetween, seekerId),
    };
  }

  const peakStatus = getPeakHoursStatus();
  if (!peakStatus.isOpen) {
    throw httpError(
      403,
      "Abhi Peer Matching hours closed hain — tab tak Sahaj Companion (AI) ke saath baat kar sakte ho.",
      { peakHours: peakStatus }
    );
  }

  const listener = await userRepo.findUserById(targetUserId);
  if (
    !listener ||
    !listener.isOnline ||
    listener.liveMode !== "ready_to_listen"
  ) {
    throw httpError(
      409,
      "Yeh user abhi offline ho gaye hain — list se kisi aur ko ya Sahaj Companion ko select karein."
    );
  }

  const busyOthers = await sessionRepo.findBusyListenerIdsForOtherSeekers(
    seekerId
  );
  if (busyOthers.some((id) => String(id) === String(targetUserId))) {
    throw httpError(
      409,
      "Yeh listener abhi kisi aur chat mein hain — list se kisi aur ko ya Sahaj Companion ko select karein."
    );
  }

  try {
    const created = await sessionRepo.createSession({
      seekerId,
      listenerId: listener._id,
      intakeId: intake._id,
      mode: "peer_match",
      status: "awaiting_card_consent",
      matchTier: 1,
      intensity: intake.intensity,
      stressBefore: intake.stressBefore,
      draftContextCard,
    });
    const populated = await sessionRepo.findSessionByIdPopulated(created._id);
    return {
      matched: true,
      selected: "peer",
      peakHours: peakStatus,
      session: toPublicSession(populated, seekerId),
    };
  } catch (err) {
    if (err.code === 11000) {
      throw httpError(
        409,
        "Yeh listener abhi kisi aur chat mein connect ho gaye hain — please koi aur select karein."
      );
    }
    throw err;
  }
}

export async function requestMatch({ seekerId, intakeId }) {
  if (!mongoose.isValidObjectId(intakeId)) {
    throw httpError(400, "Valid intakeId is required.");
  }

  const peakStatus = getPeakHoursStatus();
  if (!peakStatus.isOpen) {
    throw httpError(403, "Peer matching is only open during Peak Hours.", {
      peakHours: peakStatus,
    });
  }

  const seeker = await userRepo.findUserById(seekerId);
  if (!seeker) throw httpError(404, "User not found.");

  const intake = await sessionRepo.consumeIntakeAtomic({
    intakeId,
    userId: seekerId,
  });
  if (!intake) {
    throw httpError(
      400,
      "Verified green intake not found, expired, or already used."
    );
  }

  const busyListenerIds = await sessionRepo.findBusyListenerIds();
  const excludeIds = [seekerId, ...busyListenerIds];

  const candidates = await sessionRepo.findAllAvailableListeners({ excludeIds });

  const draftContextCard = {
    topic: intake.topic,
    emotion: intake.emotion,
    language: intake.language,
    intent: intake.intent,
    intensity: intake.intensity,
    safeSummary: intake.safeSummary,
    sharedType: null,
  };

  const ranked = rankCandidates(
    candidates,
    intake,
    normalizeTopic(intake.topic),
    seeker.ageBracket
  );

  for (const { candidate, tier } of ranked) {
    try {
      const created = await sessionRepo.createSession({
        seekerId,
        listenerId: candidate._id,
        intakeId: intake._id,
        mode: "peer_match",
        status: "awaiting_card_consent",
        matchTier: tier,
        intensity: intake.intensity,
        stressBefore: intake.stressBefore,
        draftContextCard,
      });

      const populated = await sessionRepo.findSessionByIdPopulated(created._id);
      return {
        matched: true,
        peakHours: peakStatus,
        session: toPublicSession(populated, seekerId),
      };
    } catch (err) {
      if (err.code === 11000) continue;
      throw err;
    }
  }

  const warmupSession = await sessionRepo.createSession({
    seekerId,
    listenerId: null,
    intakeId: intake._id,
    mode: "ai_warmup",
    status: "ai_warmup",
    matchTier: 0,
    intensity: intake.intensity,
    stressBefore: intake.stressBefore,
    draftContextCard,
  });

  return {
    matched: false,
    fallback: "ai_warmup",
    message:
      intake.intensity === 3
        ? "Abhi koi experienced listener free nahi hai — tab tak AI Warm-Up available hai."
        : "Abhi koi peer listener free nahi hai — tab tak AI Warm-Up available hai.",
    peakHours: peakStatus,
    session: toPublicSession(warmupSession, seekerId),
  };
}

export async function decideContextCard({
  userId,
  sessionId,
  action,
  editedSummary,
  editedIntent,
}) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }
  if (!["share", "edit", "fresh_start"].includes(action)) {
    throw httpError(400, "action must be share, edit, or fresh_start.");
  }

  const session = await sessionRepo.findSessionByIdPopulated(sessionId);
  if (!session) throw httpError(404, "Session not found.");
  if (getIdString(session.seekerId) !== String(userId)) {
    throw httpError(403, "Only the seeker can approve the context card.");
  }
  if (session.status !== "awaiting_card_consent" || !session.draftContextCard) {
    throw httpError(409, "Context card decision is already complete.");
  }

  const draft = session.draftContextCard;
  let sharedContextCard;

  if (action === "share") {
    sharedContextCard = {
      topic: draft.topic,
      emotion: draft.emotion,
      language: draft.language,
      intent: draft.intent,
      intensity: draft.intensity,
      safeSummary: draft.safeSummary,
      sharedType: "approved",
    };
  } else if (action === "edit") {
    const safety = checkSafetyTiers(editedSummary);
    if (safety.tier === "red") {
      await sessionRepo.escalateSessionAtomic({ sessionId, seekerId: userId });
      return {
        escalated: true,
        safetyTier: "red",
        message:
          "Yeh peer chat is situation ke liye safe replacement nahi hai. Please abhi helpline se connect karein.",
        resources: HELPLINE_RESOURCES,
      };
    }
    if (safety.tier === "amber") {
      throw httpError(
        400,
        "Please apna card short aur neutral rakhein. Heavy distress mein helpline 14416 hamesha available hai."
      );
    }

    const filtered = runFastPreFilter(editedSummary, { maxLength: 140 });
    if (filtered.blocked) {
      throw httpError(400, filtered.userHint, {
        reasonCode: filtered.reasonCode,
      });
    }

    const nextIntent =
      editedIntent && INTENTS.includes(editedIntent)
        ? editedIntent
        : draft.intent;

    sharedContextCard = {
      topic: draft.topic,
      emotion: draft.emotion,
      language: draft.language,
      intent: nextIntent,
      intensity: draft.intensity,
      safeSummary: filtered.cleanText,
      sharedType: "edited",
    };
  } else {
    sharedContextCard = {
      topic: null,
      emotion: null,
      language: draft.language,
      intent: draft.intent,
      intensity: draft.intensity,
      safeSummary: "",
      sharedType: "fresh_start",
    };
  }

  const expiresAt = new Date(Date.now() + DEFAULT_SESSION_MINUTES * 60 * 1000);
  const updated = await sessionRepo.submitConsentCardAtomic({
    sessionId,
    seekerId: userId,
    sharedContextCard,
    expiresAt,
  });

  if (!updated) throw httpError(409, "Context card was already handled.");

  const firstText =
    sharedContextCard.sharedType !== "fresh_start"
      ? String(sharedContextCard.safeSummary || "").trim()
      : "";

  if (firstText) {
    await messageRepo.createMessage({
      sessionId: updated._id,
      senderId: userId,
      senderAlias: updated.seekerId?.anonymousAlias || "Anonymous peer",
      text: firstText,
    });
  }

  return {
    escalated: false,
    session: toPublicSession(updated, userId),
  };
}

export async function getCurrentSession(userId) {
  const session = await sessionRepo.findOpenPeerSessionForUser(userId);
  return { session: session ? toPublicSession(session, userId) : null };
}

export async function getSessionById({ userId, sessionId }) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }
  const session = await sessionRepo.findSessionByIdPopulated(sessionId);
  if (!session) throw httpError(404, "Session not found.");
  const isParticipant =
    getIdString(session.seekerId) === String(userId) ||
    getIdString(session.listenerId) === String(userId);
  if (!isParticipant) {
    throw httpError(403, "You do not have access to this session.");
  }
  return { session: toPublicSession(session, userId) };
}

export async function cancelSession({ userId, sessionId }) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }

  const removed = await sessionRepo.deleteUnstartedAwaitingSession({
    sessionId,
    userId,
  });
  if (removed) {
    return {
      cancelled: true,
      releasedIntakeId: removed.intakeId?.toString() || null,
      sessionId: removed._id.toString(),
      status: "cancelled",
    };
  }

  const cancelled = await sessionRepo.cancelSessionAtomic({ sessionId, userId });
  if (!cancelled) {
    throw httpError(404, "No pending or warm-up session found to cancel.");
  }
  return {
    cancelled: true,
    sessionId: cancelled._id.toString(),
    status: cancelled.status,
  };
}
