import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import mongoose from "mongoose";
import { ChatSession } from "../models/ChatSession.js";
import { SafetyEvent } from "../models/SafetyEvent.js";
import { User } from "../models/User.js";
import { HELPLINE_RESOURCES } from "../constants/domain.js";
import { runFastPreFilter, checkSafetyTiers } from "../services/preFilterService.js";
import { hashOpaqueId } from "../services/cryptoService.js";
import { isResumablePeerSession } from "../services/reviewService.js";
import * as messageRepo from "../repositories/messageRepo.js";
import * as shadowModService from "../services/shadowModService.js";
import * as lifecycleService from "../services/sessionLifecycleService.js";

let ioInstance = null;
const idleTimers = new Map();
const sessionTimers = new Map();
const shadowInFlight = new Set();

function roomName(sessionId) {
  return `session:${sessionId}`;
}

function userRoomName(userId) {
  return `user:${userId}`;
}

function getIdString(field) {
  if (!field) return null;
  return field._id ? field._id.toString() : field.toString();
}

export function clearSessionTimers(sessionId) {
  const id = String(sessionId);
  if (idleTimers.has(id)) {
    clearTimeout(idleTimers.get(id));
    idleTimers.delete(id);
  }
  const list = sessionTimers.get(id) || [];
  list.forEach((t) => clearTimeout(t));
  sessionTimers.delete(id);
}

export function notifySessionEnded(sessionId, payload) {
  clearSessionTimers(sessionId);
  if (ioInstance) {
    ioInstance.to(roomName(sessionId)).emit("session:ended", payload);
  }
  void ChatSession.findById(sessionId)
    .select("seekerId listenerId")
    .lean()
    .then((s) => {
      if (!s || !ioInstance) return;
      const seekerId = getIdString(s.seekerId);
      const listenerId = getIdString(s.listenerId);
      if (seekerId) ioInstance.to(userRoomName(seekerId)).emit("inbox:updated", { sessionId });
      if (listenerId) ioInstance.to(userRoomName(listenerId)).emit("inbox:updated", { sessionId });
    })
    .catch(() => {});
}

export async function notifySupportRequest(sessionId, eventType = "matched") {
  if (!ioInstance || !mongoose.isValidObjectId(sessionId)) return;
  try {
    const session = await ChatSession.findById(sessionId)
      .populate("seekerId", "anonymousAlias avatarId")
      .populate("listenerId", "anonymousAlias avatarId")
      .lean();
    if (!session || !session.listenerId || !session.seekerId) return;

    const seekerId = getIdString(session.seekerId);
    const listenerId = getIdString(session.listenerId);
    const card = session.sharedContextCard || session.draftContextCard || null;

    if (seekerId) {
      ioInstance.to(userRoomName(seekerId)).emit("inbox:updated", { sessionId: String(sessionId) });
    }
    if (listenerId) {
      ioInstance.to(userRoomName(listenerId)).emit("inbox:support_request", {
        eventType,
        sessionId: String(sessionId),
        senderId: seekerId,
        senderAlias: session.seekerId.anonymousAlias || "Anonymous peer",
        senderAvatarId: session.seekerId.avatarId || "minimal_default",
        senderRole: "seeker",
        status: session.status,
        topic: card?.topic || "general_vent",
        safeSummary:
          session.status === "active" &&
          session.sharedContextCard?.sharedType !== "fresh_start"
            ? session.sharedContextCard?.safeSummary || ""
            : "",
        createdAt: new Date().toISOString(),
      });
    }
  } catch {
    // Non-blocking notification
  }
}

function resetIdleTimer(sessionId) {
  const id = String(sessionId);
  if (idleTimers.has(id)) {
    clearTimeout(idleTimers.get(id));
  }
  const idleMs = Number(process.env.IDLE_ICEBREAKER_MS) || 90_000;
  const timer = setTimeout(() => {
    idleTimers.delete(id);
    if (ioInstance) {
      ioInstance.to(roomName(id)).emit("chat:icebreaker_available", {
        prompt: "Icebreaker chahiye?",
      });
    }
  }, idleMs);
  idleTimers.set(id, timer);
}

// Auto-expire disabled: conversations have no time limit and can be resumed anytime.
function armSessionTimers() {}

async function runShadowCheckIfReady(sessionId) {
  const id = String(sessionId);
  if (shadowInFlight.has(id)) return;
  const batchSize = Number(process.env.SHADOW_BATCH_SIZE) || 3;

  shadowInFlight.add(id);
  try {
    const unchecked = await messageRepo.findRecentUncheckedMessages(id, 4);
    if (unchecked.length < batchSize) return;

    const result = await shadowModService.runShadowBatchModeration(unchecked);
    const batchIds = unchecked.map((m) => m._id);

    if (result.flagged && result.category === "crisis" && result.severity === "high") {
      await SafetyEvent.create({
        sessionId: id,
        source: "async_shadow",
        reasonCode: "SHADOW_CRISIS",
        severity: "high",
        actionTaken: "escalated",
      });
      const endRes = await lifecycleService.endAndWipeSession({
        sessionId: id,
        reason: "safety_escalation",
      });
      clearSessionTimers(id);
      ioInstance?.to(roomName(id)).emit("safety:escalated", {
        message:
          "Yeh peer chat is situation ke liye safe replacement nahi hai. Please abhi helpline se connect karein.",
        resources: HELPLINE_RESOURCES,
        wipedCount: endRes.wipedCount,
      });
      return;
    }

    if (result.flagged && result.flaggedMessageIds.length > 0) {
      await messageRepo.retractMessages(result.flaggedMessageIds);
      await messageRepo.markMessagesChecked(batchIds);
      await SafetyEvent.create({
        sessionId: id,
        source: "async_shadow",
        reasonCode: `SHADOW_${result.category.toUpperCase()}`,
        severity: result.severity === "high" ? "high" : "medium",
        actionTaken: "retracted",
      });
      ioInstance?.to(roomName(id)).emit("chat:message_retracted", {
        messageIds: result.flaggedMessageIds,
        reasonCode: result.category,
      });
      return;
    }

    await messageRepo.markMessagesChecked(batchIds);
  } catch (err) {
    console.error("Shadow moderation failed:", err.message);
  } finally {
    shadowInFlight.delete(id);
  }
}

async function verifyChatParticipant(sessionId, userId) {
  if (!mongoose.isValidObjectId(sessionId)) return null;
  const session = await ChatSession.findById(sessionId);
  if (!session || !isResumablePeerSession(session)) return null;
  const isParticipant =
    getIdString(session.seekerId) === userId ||
    getIdString(session.listenerId) === userId;
  return isParticipant ? session : null;
}

export function attachChatSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization || "";
      const rawToken =
        socket.handshake.auth?.token ||
        (authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "");
      if (!rawToken) return next(new Error("AUTH_REQUIRED"));

      const payload = jwt.verify(rawToken, process.env.JWT_SECRET);
      if (payload.purpose !== "access" || !payload.sub) {
        return next(new Error("INVALID_TOKEN"));
      }
      const user = await User.findById(payload.sub).select("anonymousAlias avatarId");
      if (!user) return next(new Error("USER_NOT_FOUND"));

      socket.data.userId = user._id.toString();
      socket.data.alias = user.anonymousAlias;
      socket.data.avatarId = user.avatarId || "minimal_default";
      next();
    } catch {
      next(new Error("INVALID_TOKEN"));
    }
  });

  ioInstance.on("connection", (socket) => {
    const { userId, alias, avatarId } = socket.data;
    void socket.join(userRoomName(userId));

    socket.on("session:join", async ({ sessionId } = {}, ack) => {
      try {
        const session = await verifyChatParticipant(sessionId, userId);
        if (!session) {
          return ack?.({ ok: false, error: "Conversation not available." });
        }

        await socket.join(roomName(sessionId));
        const isSeeker = getIdString(session.seekerId) === userId;
        const partnerId = isSeeker ? session.listenerId : session.seekerId;

        const [, , partnerDoc, messages] = await Promise.all([
          User.updateOne(
            { _id: userId },
            { $set: { isOnline: true, lastSeenAt: new Date() } }
          ),
          ChatSession.updateOne(
            { _id: session._id },
            {
              $set: isSeeker
                ? { seekerLastReadAt: new Date() }
                : { listenerLastReadAt: new Date() },
            }
          ),
          partnerId
            ? User.findById(partnerId)
                .select("anonymousAlias avatarId isOnline liveMode ratingAvg ratingCount")
                .lean()
            : Promise.resolve(null),
          messageRepo.findMessagesForSession(sessionId),
        ]);

        armSessionTimers(sessionId);
        resetIdleTimer(sessionId);

        ack?.({
          ok: true,
          sessionId,
          role: isSeeker ? "seeker" : "listener",
          status: session.status,
          canSend: true,
          sharedContextCard: session.sharedContextCard,
          partner: partnerDoc
            ? {
                id: partnerDoc._id.toString(),
                alias: partnerDoc.anonymousAlias || "Anonymous peer",
                avatarId: partnerDoc.avatarId || "minimal_default",
                isOnline: Boolean(partnerDoc.isOnline),
                liveMode: partnerDoc.liveMode || "offline",
                ratingAvg:
                  partnerDoc.ratingCount > 0 && partnerDoc.ratingAvg != null
                    ? Number(partnerDoc.ratingAvg.toFixed(1))
                    : null,
                ratingCount: partnerDoc.ratingCount || 0,
              }
            : null,
          messages: messages.map((m) => ({
            id: m._id.toString(),
            senderId: getIdString(m.senderId) || null,
            senderAlias: m.senderAlias,
            text: m.text,
            retracted: m.retracted,
            createdAt: m.createdAt,
          })),
        });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    socket.on("chat:typing", ({ sessionId, isTyping } = {}) => {
      if (!sessionId) return;
      resetIdleTimer(sessionId);
      socket.to(roomName(sessionId)).emit("partner:typing", {
        alias,
        isTyping: Boolean(isTyping),
      });
    });

    socket.on("chat:message", async ({ sessionId, text } = {}, ack) => {
      try {
        const session = await verifyChatParticipant(sessionId, userId);
        if (!session) {
          return ack?.({ ok: false, error: "This conversation cannot accept new messages." });
        }

        const safety = checkSafetyTiers(text);
        if (safety.tier === "red") {
          await SafetyEvent.create({
            sessionId: session._id,
            source: "crisis_gate",
            reasonCode: safety.reasonCode,
            severity: "high",
            actionTaken: "escalated",
            targetHash: hashOpaqueId(userId),
          });
          const endRes = await lifecycleService.endAndWipeSession({
            sessionId,
            reason: "safety_escalation",
          });
          clearSessionTimers(sessionId);
          ioInstance.to(roomName(sessionId)).emit("safety:escalated", {
            message:
              "Yeh peer chat is situation ke liye safe replacement nahi hai. Please abhi helpline se connect karein.",
            resources: HELPLINE_RESOURCES,
            wipedCount: endRes.wipedCount,
          });
          return ack?.({ ok: false, escalated: true, reasonCode: safety.reasonCode });
        }

        if (safety.tier === "amber") {
          await SafetyEvent.create({
            sessionId: session._id,
            source: "crisis_gate",
            reasonCode: safety.reasonCode,
            severity: "medium",
            actionTaken: "flagged",
          });
          socket.emit("safety:amber", {
            prompt:
              "Lagta hai abhi kaafi heavy chal raha hai. Kya sach mein khud ko hurt karne ka khayal aa raha hai?",
            resources: HELPLINE_RESOURCES,
          });
        }

        const filtered = runFastPreFilter(text, { maxLength: 500 });
        if (filtered.blocked) {
          await SafetyEvent.create({
            sessionId: session._id,
            source: "fast_path",
            reasonCode: filtered.reasonCode,
            severity: "low",
            actionTaken: "blocked",
            targetHash: hashOpaqueId(userId),
          });
          return ack?.({
            ok: false,
            blocked: true,
            reasonCode: filtered.reasonCode,
            userHint: filtered.userHint,
          });
        }

        const saved = await messageRepo.createMessage({
          sessionId: session._id,
          senderId: userId,
          senderAlias: alias,
          text: filtered.cleanText,
        });

        const isSeeker = getIdString(session.seekerId) === userId;
        const recipientId = isSeeker
          ? getIdString(session.listenerId)
          : getIdString(session.seekerId);

        await ChatSession.updateOne(
          { _id: session._id },
          {
            $set: isSeeker
              ? { seekerLastReadAt: saved.createdAt }
              : { listenerLastReadAt: saved.createdAt },
          }
        );

        const msgPayload = {
          id: saved._id.toString(),
          senderId: userId,
          senderAlias: saved.senderAlias,
          text: saved.text,
          retracted: false,
          createdAt: saved.createdAt,
        };

        resetIdleTimer(sessionId);
        ioInstance.to(roomName(sessionId)).emit("chat:message", msgPayload);

        if (recipientId) {
          const card = session.sharedContextCard || session.draftContextCard || null;
          ioInstance.to(userRoomName(recipientId)).emit("inbox:new_message", {
            sessionId: session._id.toString(),
            messageId: msgPayload.id,
            senderId: userId,
            senderAlias: alias,
            senderAvatarId: avatarId,
            senderRole: isSeeker ? "seeker" : "listener",
            topic: card?.topic || "general_vent",
            status: session.status,
            text: msgPayload.text,
            createdAt: msgPayload.createdAt,
          });
        }

        ioInstance.to(userRoomName(userId)).emit("inbox:updated", {
          sessionId: session._id.toString(),
        });

        ack?.({ ok: true, message: msgPayload });
        void runShadowCheckIfReady(sessionId);
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    socket.on("chat:request_icebreaker", async ({ sessionId } = {}, ack) => {
      try {
        const session = await verifyChatParticipant(sessionId, userId);
        if (!session) return ack?.({ ok: false, error: "Chat not available." });
        const prompt = await shadowModService.generateIcebreaker(
          session.sharedContextCard
        );
        resetIdleTimer(sessionId);
        ioInstance.to(roomName(sessionId)).emit("chat:icebreaker", { prompt });
        ack?.({ ok: true, prompt });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    socket.on("session:end", async ({ sessionId } = {}, ack) => {
      try {
        const res = await lifecycleService.endAndWipeSession({
          sessionId,
          reason: "completed",
          actorUserId: userId,
          requireParticipant: true,
        });
        if (!res.alreadyEnded) {
          notifySessionEnded(sessionId, res);
        }
        ack?.({ ok: true, ...res });
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    socket.on("disconnect", () => {
      void User.updateOne({ _id: userId }, { $set: { lastSeenAt: new Date() } });
    });
  });

  return ioInstance;
}
