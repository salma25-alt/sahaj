import mongoose from "mongoose";
import { INTENTS, HELPLINE_RESOURCES } from "../constants/domain.js";
import { runFastPreFilter, checkSafetyTiers } from "./preFilterService.js";
import { getPeakHoursStatus } from "./peakHoursService.js";
import * as sessionRepo from "../repositories/sessionRepo.js";
import * as userRepo from "../repositories/userRepo.js";

const DEFAULT_SESSION_MINUTES = 25;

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

function toPublicSession(session, viewerId) {
  const seekerId = getIdString(session.seekerId);
  const isSeeker = seekerId === viewerId;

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

function rankCandidates(candidates, intake, seekerAgeBracket) {
  return candidates
    .map((candidate) => {
      const topicMatch = candidate.canSupportTopics?.includes(intake.topic);
      const sameAge = candidate.ageBracket === seekerAgeBracket;
      let tier = 4;

      if (topicMatch && sameAge) tier = 1;
      else if (topicMatch) tier = 2;
      else if (candidate.openToGeneralListen) tier = 3;

      return { candidate, tier };
    })
    .sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      return (
        (a.candidate.completedListenerChats || 0) -
        (b.candidate.completedListenerChats || 0)
      );
    });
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

  const existingOpen = await sessionRepo.findOpenSessionForUser(seekerId);
  if (existingOpen) {
    throw httpError(409, "You already have an active session.", {
      sessionId: existingOpen._id.toString(),
    });
  }

  const seeker = await userRepo.findUserById(seekerId);
  if (!seeker) {
    throw httpError(404, "User not found.");
  }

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

  const candidates = await sessionRepo.findEligibleListeners({
    excludeIds,
    language: intake.language,
    requireExperienced: intake.intensity === 3,
  });

  const draftContextCard = {
    topic: intake.topic,
    emotion: intake.emotion,
    language: intake.language,
    intent: intake.intent,
    intensity: intake.intensity,
    safeSummary: intake.safeSummary,
    sharedType: null,
  };

  const ranked = rankCandidates(candidates, intake, seeker.ageBracket);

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
  if (!session) {
    throw httpError(404, "Session not found.");
  }
  if (getIdString(session.seekerId) !== userId) {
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

  if (!updated) {
    throw httpError(409, "Context card was already handled.");
  }

  return {
    escalated: false,
    session: toPublicSession(updated, userId),
  };
}

export async function getCurrentSession(userId) {
  const session = await sessionRepo.findOpenSessionForUser(userId);
  return { session: session ? toPublicSession(session, userId) : null };
}

export async function getSessionById({ userId, sessionId }) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }
  const session = await sessionRepo.findSessionByIdPopulated(sessionId);
  if (!session) {
    throw httpError(404, "Session not found.");
  }
  const isParticipant =
    getIdString(session.seekerId) === userId ||
    getIdString(session.listenerId) === userId;
  if (!isParticipant) {
    throw httpError(403, "You do not have access to this session.");
  }
  return { session: toPublicSession(session, userId) };
}

export async function cancelSession({ userId, sessionId }) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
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
