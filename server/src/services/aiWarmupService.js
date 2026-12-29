import mongoose from "mongoose";
import { GoogleGenAI } from "@google/genai";
import { HELPLINE_RESOURCES } from "../constants/domain.js";
import { runFastPreFilter, checkSafetyTiers } from "./preFilterService.js";
import * as sessionRepo from "../repositories/sessionRepo.js";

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

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .slice(-4)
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
}

async function callGeminiWarmup({ card, history, cleanText }, timeoutMs = 6000) {
  const apiKey = process.env.GEMINI_API_KEY;
  const modelChain = [
    process.env.GEMINI_PRIMARY_MODEL,
    process.env.GEMINI_FALLBACK_MODEL,
  ].filter(Boolean);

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
      const status = err?.status || err?.code;
      if (![404, 429, 503].includes(status) && err.message !== "AI_TIMEOUT") {
        break;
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
  if (getIdString(session.seekerId) !== userId) {
    throw httpError(403, "Only the seeker can use this warm-up room.");
  }
  if (session.status !== "ai_warmup") {
    throw httpError(409, "This session is not in AI Warm-Up mode.");
  }

  const safety = checkSafetyTiers(text);
  if (safety.tier === "red") {
    await sessionRepo.escalateWarmupAtomic({ sessionId, seekerId: userId });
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

  try {
    const result = await callGeminiWarmup({
      card: session.draftContextCard,
      history,
      cleanText: filtered.cleanText,
    });
    return { escalated: false, safetyTier: "green", ...result };
  } catch (err) {
    console.error("Warm-up AI failed:", err.message);
    return {
      escalated: false,
      safetyTier: "green",
      fallbackUsed: true,
      reply:
        "Main sun raha hoon — yeh sab kaafi tiring lag raha hai. Agar mann ho toh batao abhi sabse zyada kis cheez ka pressure feel ho raha hai?",
    };
  }
}
