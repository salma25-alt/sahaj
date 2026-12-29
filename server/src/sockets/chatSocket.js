import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import mongoose from "mongoose";
import { ChatSession } from "../models/ChatSession.js";
import { SafetyEvent } from "../models/SafetyEvent.js";
import { User } from "../models/User.js";
import { HELPLINE_RESOURCES } from "../constants/domain.js";
import { runFastPreFilter, checkSafetyTiers } from "../services/preFilterService.js";
import { hashOpaqueId } from "../services/cryptoService.js";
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

function armSessionTimers(sessionId, expiresAt) {
  const id = String(sessionId);
  const existing = sessionTimers.get(id) || [];
  existing.forEach((t) => clearTimeout(t));

  const timers = [];
  const msRemaining = new Date(expiresAt).getTime() - Date.now();
  if (msRemaining <= 0) {
    void lifecycleService
      .endAndWipeSession({ sessionId: id, reason: "timer_expired" })
      .then((res) => {
        if (!res.alreadyEnded) notifySessionEnded(id, res);
      });
    return;
  }

  const softWarnDelay = msRemaining - 5 * 60 * 1000;
  if (softWarnDelay > 0) {
    timers.push(
      setTimeout(() => {
        ioInstance?.to(roomName(id)).emit("session:soft_warning", {
          minutesLeft: 5,
          message: "5 min bache hain, koi baat adhuri ho toh wrap up kar lo.",
        });
      }, softWarnDelay)
    );
  }

  const extendOfferDelay = msRemaining - 2 * 60 * 1000;
  if (extendOfferDelay > 0) {
    timers.push(
      setTimeout(() => {
        ioInstance?.to(roomName(id)).emit("session:extension_offer", {
          minutesToAdd: 10,
          message: "+10 min aur? (Dono agree karein toh hi extend hoga)",
        });
      }, extendOfferDelay)
    );
  }

  timers.push(
    setTimeout(() => {
      void lifecycleService
        .endAndWipeSession({ sessionId: id, reason: "timer_expired" })
        .then((res) => {
          if (!res.alreadyEnded) notifySessionEnded(id, res);
        });
    }, msRemaining)
  );

  sessionTimers.set(id, timers);
}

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

async function verifyActiveParticipant(sessionId, userId) {
  if (!mongoose.isValidObjectId(sessionId)) return null;
  const session = await ChatSession.findById(sessionId);
  if (!session || session.status !== "active") return null;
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
      const user = await User.findById(payload.sub).select("anonymousAlias");
      if (!user) return next(new Error("USER_NOT_FOUND"));

      socket.data.userId = user._id.toString();
      socket.data.alias = user.anonymousAlias;
      next();
    } catch {
      next(new Error("INVALID_TOKEN"));
    }
  });

  ioInstance.on("connection", (socket) => {
    const { userId, alias } = socket.data;

    socket.on("session:join", async ({ sessionId } = {}, ack) => {
      try {
        const session = await verifyActiveParticipant(sessionId, userId);
        if (!session) {
          return ack?.({ ok: false, error: "Active session not found." });
        }

        await socket.join(roomName(sessionId));
        await User.updateOne(
          { _id: userId },
          { $set: { isOnline: true, lastSeenAt: new Date() } }
        );

        const messages = await messageRepo.findMessagesForSession(sessionId);
        armSessionTimers(sessionId, session.expiresAt);
        resetIdleTimer(sessionId);

        ack?.({
          ok: true,
          sessionId,
          role: getIdString(session.seekerId) === userId ? "seeker" : "listener",
          sharedContextCard: session.sharedContextCard,
          expiresAt: session.expiresAt,
          extendedOnce: session.extendedOnce,
          messages: messages.map((m) => ({
            id: m._id.toString(),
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
        const session = await verifyActiveParticipant(sessionId, userId);
        if (!session) {
          return ack?.({ ok: false, error: "Session is not active." });
        }

        // Crisis gate runs FIRST so urgent help never gets masked as PII error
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

        const msgPayload = {
          id: saved._id.toString(),
          senderAlias: saved.senderAlias,
          text: saved.text,
          retracted: false,
          createdAt: saved.createdAt,
        };

        resetIdleTimer(sessionId);
        ioInstance.to(roomName(sessionId)).emit("chat:message", msgPayload);
        ack?.({ ok: true, message: msgPayload });

        // Async Smart Path (non-blocking)
        void runShadowCheckIfReady(sessionId);
      } catch (err) {
        ack?.({ ok: false, error: err.message });
      }
    });

    socket.on("chat:request_icebreaker", async ({ sessionId } = {}, ack) => {
      try {
        const session = await verifyActiveParticipant(sessionId, userId);
        if (!session) return ack?.({ ok: false, error: "Session not active." });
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

    socket.on("session:request_extension", async ({ sessionId } = {}, ack) => {
      try {
        const session = await verifyActiveParticipant(sessionId, userId);
        if (!session) return ack?.({ ok: false, error: "Session not active." });
        if (session.extendedOnce) {
          return ack?.({ ok: false, error: "Session was already extended once." });
        }

        const updated = await ChatSession.findOneAndUpdate(
          { _id: sessionId, status: "active", extendedOnce: false },
          {
            $addToSet: { extensionAcceptedBy: userId },
            $set: { extensionRequestedBy: session.extensionRequestedBy || userId },
          },
          { returnDocument: "after" }
        );
        if (!updated) {
          return ack?.({ ok: false, error: "Cannot extend session right now." });
        }

        if (updated.extensionAcceptedBy.length >= 2) {
          const newExpiresAt = new Date(
            updated.expiresAt.getTime() + 10 * 60 * 1000
          );
          const finalized = await ChatSession.findOneAndUpdate(
            { _id: sessionId, status: "active", extendedOnce: false },
            { $set: { extendedOnce: true, expiresAt: newExpiresAt } },
            { returnDocument: "after" }
          );
          if (finalized) {
            armSessionTimers(sessionId, finalized.expiresAt);
            ioInstance.to(roomName(sessionId)).emit("session:extended", {
              expiresAt: finalized.expiresAt,
              addedMinutes: 10,
            });
            return ack?.({ ok: true, extended: true, expiresAt: finalized.expiresAt });
          }
        }

        socket.to(roomName(sessionId)).emit("session:extension_requested", {
          byAlias: alias,
          message: `${alias} ne +10 min extend karne ka option select kiya hai.`,
        });
        ack?.({ ok: true, extended: false, waitingForPartner: true });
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
