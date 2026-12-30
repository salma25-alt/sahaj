import mongoose from "mongoose";
import { GoogleGenAI } from "@google/genai";
import { HELPLINE_RESOURCES } from "../constants/domain.js";
import { ChatSession } from "../models/ChatSession.js";
import { Message } from "../models/Message.js";
import { User } from "../models/User.js";
import { runFastPreFilter, checkSafetyTiers } from "./preFilterService.js";
import * as sessionRepo from "../repositories/sessionRepo.js";
import * as messageRepo from "../repositories/messageRepo.js";

export const AI_COMPANION_ALIAS = "Sahaj Companion";
export const WARMUP_GREETING =
  "Hi! Abhi koi peer listener live nahi tha, par tab tak main yahin hoon. Araam se likh sakte ho — koi jaldi nahi hai.";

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

function serializeMsg(doc) {
  const senderId = getIdString(doc.senderId);
  return {
    id: doc._id.toString(),
    senderId,
    senderType: doc.senderType || (senderId ? "user" : "ai"),
    senderAlias: doc.senderAlias,
    text: doc.retracted ? "This message was removed for safety." : doc.text,
    retracted: Boolean(doc.retracted),
    createdAt: doc.createdAt,
  };
}

function extractErrorStatus(err) {
  const direct = Number(err?.status ?? err?.code ?? err?.response?.status);
  if (Number.isFinite(direct) && direct >= 100 && direct < 600) return direct;
  const msg = String(err?.message || "");
  const match = msg.match(/"code"\s*:\s*(\d{3})|\b(404|429|500|502|503|504)\b/);
  return match ? Number(match[1] || match[2]) : null;
}

function isRetryableAiError(err) {
  const status = extractErrorStatus(err);
  if ([404, 429, 500, 502, 503, 504].includes(status)) return true;
  const msg = String(err?.message || "").toLowerCase();
  return (
    msg.includes("ai_timeout") ||
    msg.includes("empty_ai_reply") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("overloaded") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit") ||
    msg.includes("fetch failed") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout")
  );
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  const cleaned = history
    .slice(-6)
    .filter(
      (item) =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.text === "string"
    )
    .map((item) => {
      const text = item.text.trim().slice(0, 240);
      if (item.role === "user" && runFastPreFilter(text, { maxLength: 240 }).blocked) {
        return null;
      }
      return {
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text }],
      };
    })
    .filter(Boolean);

  while (cleaned.length > 0 && cleaned[0].role === "model") {
    cleaned.shift();
  }
  return cleaned;
}

function buildWarmupFallback(cleanText, history = [], card = null) {
  const lower = String(cleanText || "").toLowerCase();
  const isHinglish =
    card?.language === "hinglish" ||
    card?.language === "hindi" ||
    /\b(aaj|mera|meri|mujhe|nahi|bahut|thoda|kyu|kyun|yaar|lag|raha|rahi|hoon|hun|hai|ho|karna|chahiye|ghar|akela|akeli|padhai|neend|pareshan|dimag|tension|batao|suno)\b/.test(
      lower
    );

  const lastAssistant =
    [...(Array.isArray(history) ? history : [])]
      .reverse()
      .find((m) => m?.role === "assistant")?.text || "";

  let pool;
  if (/\b(exam|exams|padhai|study|studies|marks|result|assignment|backlog|test)\b/.test(lower)) {
    pool = isHinglish
      ? [
          "Exam pressure sach mein dimag thaka deta hai — abhi tum akela nahi feel karna. Chaaho toh batao kaunsa subject ya part sabse heavy lag raha hai?",
          "Ek saath sab sochne se tension aur badh jaati hai. Main yahin sun raha hoon — sabse pehle kaunsi baat mind mein ghoom rahi hai?",
        ]
      : [
          "Exam pressure can feel really draining. I am right here listening — which part feels heaviest on your mind right now?",
          "Thinking about everything at once makes it much heavier. Want to share the one thing worrying you most?",
        ];
  } else if (/\b(lonely|alone|akela|akeli|hostel|roommate|miss|friend|friends)\b/.test(lower)) {
    pool = isHinglish
      ? [
          "Aas-paas log hote hue bhi akela lagna kaafi heavy hota hai. Tumne bolkar accha kiya — aaj aisa kya hua jo zyada feel hua?",
          "Main sun raha hoon, araam se likh sakte ho. Abhi sirf dil halka karna hai ya kisi specific cheez ke baare mein baat karni hai?",
        ]
      : [
          "Feeling lonely even around people can be really hard. I am listening — did something specific bring that feeling up today?",
          "Take your time. Do you just want to vent freely right now, or talk through what happened?",
        ];
  } else if (/\b(family|ghar|parents|mummy|papa|home)\b/.test(lower)) {
    pool = isHinglish
      ? [
          "Ghar ki baatein dil par seedha lagti hain, samajh sakta hoon thakan ho rahi hogi. Jitna comfortable ho utna share kar sakte ho.",
          "Main bina judge kiye sun raha hoon. Abhi tumhare liye sabse mushkil cheez kya lag rahi hai?",
        ]
      : [
          "Family situations can weigh heavily on your mind. Share only as much as feels comfortable — I am listening without judgement.",
          "That sounds exhausting to carry. What part has felt hardest to deal with right now?",
        ];
  } else {
    pool = isHinglish
      ? [
          "Main sun raha hoon — yeh sab kaafi tiring lag raha hai. Agar mann ho toh batao abhi sabse zyada kis cheez ka pressure feel ho raha hai?",
          "Araam se apne words mein likho, koi jaldi nahi hai. Abhi bas sunna chahoge ya ek chhota gentle step sochein?",
          "Itna sab andar rakhna mushkil hota hai. Chaaho toh wahin se continue karo jahan se heavy feel ho raha tha.",
        ]
      : [
          "I hear you — that sounds really tiring to carry. If you feel like sharing, what is weighing on you the most right now?",
          "Take your time, no rush at all. Would you prefer just to vent, or think of one gentle next step together?",
          "Holding all of that in is hard. Feel free to write a little more about what has been on your mind.",
        ];
  }

  return pool.find((line) => line !== lastAssistant) || pool[0];
}

async function callGeminiWarmup({ card, history, cleanText }, timeoutMs = 8000) {
  const apiKey = process.env.GEMINI_API_KEY;
  const modelChain = [
    ...new Set(
      [process.env.GEMINI_PRIMARY_MODEL, process.env.GEMINI_FALLBACK_MODEL].filter(Boolean)
    ),
  ];

  if (!apiKey || modelChain.length === 0) {
    throw new Error("GEMINI_CONFIG_MISSING");
  }

  const ai = new GoogleGenAI({ apiKey });
  const contents = [
    ...sanitizeHistory(history),
    { role: "user", parts: [{ text: cleanText }] },
  ];

  const contextHint = card
    ? `Context: topic=${card.topic}, emotion=${card.emotion}, language=${card.language}, intent=${card.intent}, intensity=${card.intensity}.`
    : "Context: everyday college student check-in.";

  let lastError;
  for (const model of modelChain) {
    let timer;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("AI_TIMEOUT")), timeoutMs);
      });

      const request = ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction:
            "You are a warm, calm AI Warm-Up Buddy in a non-clinical Indian college peer-support app while the student waits for a peer listener. " +
            contextHint +
            " Match the user's language (Hinglish/Hindi/English). Reply in 2 to 3 short, empathetic lines. " +
            "Validate feelings first; only give light practical ideas if intent is 'advice'. " +
            "Never diagnose, never claim to be a therapist or human, never ask for real names, phone numbers, or social media handles.",
          temperature: 0.6,
        },
      });

      request.catch(() => {});
      const response = await Promise.race([request, timeoutPromise]);
      const reply = String(response.text || "").trim();
      if (!reply) throw new Error("EMPTY_AI_REPLY");
      return { reply: reply.slice(0, 600), fallbackUsed: false };
    } catch (err) {
      lastError = err;
      const status = extractErrorStatus(err);
      console.warn(
        `Warm-up AI model "${model}" failed (status ${status ?? "unknown"}): ${String(err?.message || "").slice(0, 180)}`
      );
      if (!isRetryableAiError(err)) {
        throw err;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error("AI_UNAVAILABLE");
}

export async function sendWarmupMessage({
  userId,
  sessionId,
  text,
  history = [],
}) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }

  const session = await sessionRepo.findSessionByIdPopulated(sessionId);
  if (!session) {
    throw httpError(404, "Session not found.");
  }
  if (getIdString(session.seekerId) !== String(userId)) {
    throw httpError(403, "Only the seeker can use this warm-up room.");
  }
  if (session.mode !== "ai_warmup") {
    throw httpError(409, "This session is not in AI Warm-Up mode.");
  }
  if (["safety_escalation", "switched"].includes(session.endReason)) {
    throw httpError(409, "This conversation was closed by safety moderation.");
  }

  const safety = checkSafetyTiers(text);
  if (safety.tier === "red") {
    await ChatSession.updateOne(
      { _id: session._id, seekerId: userId },
      {
        $set: {
          status: "ended",
          endReason: "safety_escalation",
          endedAt: new Date(),
        },
      }
    );
    return {
      escalated: true,
      safetyTier: "red",
      message:
        "Yeh app is situation ke liye safe replacement nahi hai. Please abhi kisi trusted adult ya helpline se connect karein.",
      resources: HELPLINE_RESOURCES,
    };
  }

  if (safety.tier === "amber") {
    return {
      escalated: false,
      safetyTier: "amber",
      prompt:
        "Lagta hai abhi kaafi heavy chal raha hai. Kya sach mein khud ko hurt karne ka khayal aa raha hai, ya sirf frustration hai?",
      resources: HELPLINE_RESOURCES,
    };
  }

  const filtered = runFastPreFilter(text, { maxLength: 300 });
  if (filtered.blocked) {
    throw httpError(400, filtered.userHint, {
      reasonCode: filtered.reasonCode,
    });
  }

  const [userDoc, existingCount, recentDocs] = await Promise.all([
    User.findById(userId).select("anonymousAlias").lean(),
    messageRepo.countMessagesForSession(session._id),
    Message.find({ sessionId: session._id, retracted: { $ne: true } })
      .sort({ createdAt: -1 })
      .limit(6)
      .select("senderId senderType text")
      .lean(),
  ]);

  let greetingMessage = null;
  if (existingCount === 0) {
    const savedGreeting = await messageRepo.createMessage({
      sessionId: session._id,
      senderId: null,
      senderType: "ai",
      senderAlias: AI_COMPANION_ALIAS,
      text: WARMUP_GREETING,
      checkedByAi: true,
    });
    greetingMessage = serializeMsg(savedGreeting);
  }

  const persistedHistory = recentDocs.length
    ? [...recentDocs].reverse().map((m) => ({
        role: m.senderType === "ai" || !m.senderId ? "assistant" : "user",
        text: m.text,
      }))
    : history;

  const savedUserMsg = await messageRepo.createMessage({
    sessionId: session._id,
    senderId: userId,
    senderType: "user",
    senderAlias: userDoc?.anonymousAlias || "You",
    text: filtered.cleanText,
    checkedByAi: true,
  });

  let replyText;
  let fallbackUsed = false;
  try {
    const result = await callGeminiWarmup({
      card: session.draftContextCard,
      history: persistedHistory,
      cleanText: filtered.cleanText,
    });
    replyText = result.reply;
    fallbackUsed = result.fallbackUsed;
  } catch (err) {
    console.warn(
      "Warm-up AI unavailable, using contextual fallback:",
      String(err?.message || "").slice(0, 180)
    );
    replyText = buildWarmupFallback(
      filtered.cleanText,
      persistedHistory,
      session.draftContextCard
    );
    fallbackUsed = true;
  }

  const savedAiMsg = await messageRepo.createMessage({
    sessionId: session._id,
    senderId: null,
    senderType: "ai",
    senderAlias: AI_COMPANION_ALIAS,
    text: replyText.slice(0, 600),
    checkedByAi: true,
  });

  await ChatSession.updateOne(
    { _id: session._id },
    { $set: { seekerLastReadAt: savedAiMsg.createdAt } }
  );

  return {
    escalated: false,
    safetyTier: "green",
    fallbackUsed,
    reply: replyText.slice(0, 600),
    greetingMessage,
    userMessage: serializeMsg(savedUserMsg),
    aiMessage: serializeMsg(savedAiMsg),
  };
}
