import mongoose from "mongoose";
import { ChatSession } from "../models/ChatSession.js";
import { Message } from "../models/Message.js";
import { PeerReview } from "../models/PeerReview.js";
import { AI_COMPANION_ALIAS, WARMUP_GREETING } from "./aiWarmupService.js";
import { isResumablePeerSession, serializeReview } from "./reviewService.js";

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  err.statusCode = status;
  return err;
}

function getId(field) {
  if (!field) return null;
  return field._id ? field._id.toString() : field.toString();
}

function isResumableAiSession(session) {
  if (!session || session.mode !== "ai_warmup") return false;
  return !["safety_escalation", "switched"].includes(session.endReason);
}

function buildAiPartner() {
  return {
    id: null,
    alias: AI_COMPANION_ALIAS,
    avatarId: "soft_cloud",
    isOnline: true,
    liveMode: "ai_companion",
    isAi: true,
    lastSeenAt: null,
    ratingAvg: null,
    ratingCount: 0,
  };
}

export async function listUserChats(userId) {
  const uid = new mongoose.Types.ObjectId(userId);

  const sessions = await ChatSession.find({
    $or: [
      {
        mode: "peer_match",
        listenerId: { $ne: null },
        status: { $ne: "cancelled" },
        $or: [{ seekerId: uid }, { listenerId: uid }],
      },
      {
        mode: "ai_warmup",
        seekerId: uid,
      },
    ],
  })
    .populate(
      "seekerId",
      "anonymousAlias avatarId isOnline liveMode lastSeenAt ratingAvg ratingCount"
    )
    .populate(
      "listenerId",
      "anonymousAlias avatarId isOnline liveMode lastSeenAt ratingAvg ratingCount"
    )
    .sort({ updatedAt: -1 })
    .limit(200)
    .lean();

  if (sessions.length === 0) {
    return { chats: [], totalUnread: 0 };
  }

  const sessionIds = sessions.map((s) => s._id);

  const [latestMessages, unreadAgg, myReviews] = await Promise.all([
    Message.aggregate([
      { $match: { sessionId: { $in: sessionIds } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$sessionId", doc: { $first: "$$ROOT" } } },
    ]),
    Message.aggregate([
      {
        $match: {
          $or: sessions.map((s) => {
            const isSeeker = getId(s.seekerId) === String(userId);
            const lastRead = isSeeker ? s.seekerLastReadAt : s.listenerLastReadAt;
            return {
              sessionId: s._id,
              senderId: { $ne: uid },
              retracted: { $ne: true },
              createdAt: { $gt: lastRead ? new Date(lastRead) : new Date(0) },
            };
          }),
        },
      },
      { $group: { _id: "$sessionId", count: { $sum: 1 } } },
    ]),
    PeerReview.find({ sessionId: { $in: sessionIds }, reviewerId: uid })
      .populate("reviewerId", "anonymousAlias avatarId")
      .lean(),
  ]);

  const latestMap = new Map(
    latestMessages.map((item) => [item._id.toString(), item.doc])
  );
  const unreadMap = new Map(
    unreadAgg.map((item) => [item._id.toString(), item.count])
  );
  const reviewMap = new Map(
    myReviews.map((r) => [getId(r.sessionId), serializeReview(r, userId)])
  );

  // Keep cancelled AI chats only if they contain saved messages
  const visibleSessions = sessions.filter(
    (s) =>
      !(
        s.mode === "ai_warmup" &&
        s.status === "cancelled" &&
        !latestMap.has(s._id.toString())
      )
  );

  const chats = visibleSessions.map((s) => {
    const id = s._id.toString();
    const isAi = s.mode === "ai_warmup";
    const isSeeker = getId(s.seekerId) === String(userId);
    const partnerDoc = isSeeker ? s.listenerId : s.seekerId;
    const card = s.sharedContextCard || s.draftContextCard || null;
    const last = latestMap.get(id) || null;
    const unreadCount = isAi ? 0 : unreadMap.get(id) || 0;

    return {
      id,
      mode: s.mode,
      isAi,
      role: isSeeker ? "seeker" : "listener",
      status: s.status,
      canSend: isAi ? isResumableAiSession(s) : isResumablePeerSession(s),
      topic: card?.topic || "general_vent",
      intent: card?.intent || "vent",
      safeSummary:
        !isAi &&
        s.status === "active" &&
        s.sharedContextCard?.sharedType !== "fresh_start"
          ? s.sharedContextCard?.safeSummary || ""
          : "",
      partner: isAi
        ? buildAiPartner()
        : {
            id: getId(partnerDoc),
            alias: partnerDoc?.anonymousAlias || "Anonymous peer",
            avatarId: partnerDoc?.avatarId || "minimal_default",
            isOnline: Boolean(partnerDoc?.isOnline),
            liveMode: partnerDoc?.liveMode || "offline",
            isAi: false,
            lastSeenAt: partnerDoc?.lastSeenAt || null,
            ratingAvg:
              partnerDoc?.ratingCount > 0 && partnerDoc?.ratingAvg != null
                ? Number(partnerDoc.ratingAvg.toFixed(1))
                : null,
            ratingCount: partnerDoc?.ratingCount || 0,
          },
      myReview: isAi ? null : reviewMap.get(id) || null,
      lastMessage: last
        ? {
            id: last._id.toString(),
            senderId: getId(last.senderId),
            senderType: last.senderType || (last.senderId ? "user" : "ai"),
            senderAlias: last.senderAlias,
            isMine: getId(last.senderId) === String(userId),
            text: last.retracted
              ? "This message was removed for safety."
              : last.text,
            retracted: Boolean(last.retracted),
            createdAt: last.createdAt,
          }
        : isAi
          ? {
              id: "warmup-greeting",
              senderId: null,
              senderType: "ai",
              senderAlias: AI_COMPANION_ALIAS,
              isMine: false,
              text: WARMUP_GREETING,
              retracted: false,
              createdAt: s.createdAt,
            }
          : null,
      unreadCount,
      startedAt: s.startedAt || s.createdAt || null,
      endedAt: s.endedAt || null,
      endReason: s.endReason || null,
      updatedAt: last?.createdAt || s.updatedAt || s.createdAt,
    };
  });

  chats.sort((a, b) => {
    if (a.status === "awaiting_card_consent" && b.status !== "awaiting_card_consent") {
      return -1;
    }
    if (b.status === "awaiting_card_consent" && a.status !== "awaiting_card_consent") {
      return 1;
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  const totalUnread = chats.reduce((sum, c) => sum + c.unreadCount, 0);
  return { chats, totalUnread };
}

export async function getChatThread({ sessionId, userId }) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }

  const session = await ChatSession.findById(sessionId)
    .populate(
      "seekerId",
      "anonymousAlias avatarId isOnline liveMode lastSeenAt ratingAvg ratingCount"
    )
    .populate(
      "listenerId",
      "anonymousAlias avatarId isOnline liveMode lastSeenAt ratingAvg ratingCount"
    )
    .lean();

  if (!session) throw httpError(404, "Conversation not found.");

  const isAi = session.mode === "ai_warmup";
  const isSeeker = getId(session.seekerId) === String(userId);
  const isListener = getId(session.listenerId) === String(userId);
  if (!isSeeker && !isListener) {
    throw httpError(403, "You do not have access to this conversation.");
  }

  const partnerDoc = isSeeker ? session.listenerId : session.seekerId;
  const card = session.sharedContextCard || session.draftContextCard || null;

  const [messages, myReview] = await Promise.all([
    Message.find({ sessionId: session._id })
      .sort({ createdAt: 1 })
      .select("sessionId senderId senderAlias senderType text retracted createdAt")
      .lean(),
    isAi
      ? Promise.resolve(null)
      : PeerReview.findOne({ sessionId: session._id, reviewerId: userId })
          .populate("reviewerId", "anonymousAlias avatarId")
          .lean(),
  ]);

  const mappedMessages = messages.map((m) => {
    const senderId = getId(m.senderId);
    return {
      id: m._id.toString(),
      senderId,
      senderType: m.senderType || (senderId ? "user" : "ai"),
      senderAlias: m.senderAlias,
      text: m.retracted ? "This message was removed for safety." : m.text,
      retracted: Boolean(m.retracted),
      createdAt: m.createdAt,
    };
  });

  if (isAi && mappedMessages.length === 0) {
    mappedMessages.push({
      id: "warmup-greeting",
      senderId: null,
      senderType: "ai",
      senderAlias: AI_COMPANION_ALIAS,
      text: WARMUP_GREETING,
      retracted: false,
      createdAt: session.createdAt || new Date().toISOString(),
    });
  }

  return {
    session: {
      id: session._id.toString(),
      mode: session.mode,
      isAi,
      role: isSeeker ? "seeker" : "listener",
      status: session.status,
      canSend: isAi ? isResumableAiSession(session) : isResumablePeerSession(session),
      topic: card?.topic || "general_vent",
      intent: card?.intent || "vent",
      sharedContextCard: session.sharedContextCard || null,
      startedAt: session.startedAt || session.createdAt || null,
      endedAt: session.endedAt || null,
      endReason: session.endReason || null,
      myReview: myReview ? serializeReview(myReview, userId) : null,
      partner: isAi
        ? buildAiPartner()
        : {
            id: getId(partnerDoc),
            alias: partnerDoc?.anonymousAlias || "Anonymous peer",
            avatarId: partnerDoc?.avatarId || "minimal_default",
            isOnline: Boolean(partnerDoc?.isOnline),
            liveMode: partnerDoc?.liveMode || "offline",
            isAi: false,
            lastSeenAt: partnerDoc?.lastSeenAt || null,
            ratingAvg:
              partnerDoc?.ratingCount > 0 && partnerDoc?.ratingAvg != null
                ? Number(partnerDoc.ratingAvg.toFixed(1))
                : null,
            ratingCount: partnerDoc?.ratingCount || 0,
          },
    },
    messages: mappedMessages,
  };
}

export async function markChatRead({ sessionId, userId }) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }

  const session = await ChatSession.findById(sessionId).select("seekerId listenerId");
  if (!session) throw httpError(404, "Conversation not found.");

  const isSeeker = getId(session.seekerId) === String(userId);
  const isListener = getId(session.listenerId) === String(userId);
  if (!isSeeker && !isListener) {
    throw httpError(403, "You do not have access to this conversation.");
  }

  const now = new Date();
  await ChatSession.updateOne(
    { _id: session._id },
    { $set: isSeeker ? { seekerLastReadAt: now } : { listenerLastReadAt: now } }
  );

  return { ok: true, sessionId, readAt: now };
}
