import mongoose from "mongoose";
import { GoogleGenAI, Type } from "@google/genai";
import {
  SAFE_TOPIC_IDS,
  LANGUAGES,
  EMOTIONS,
  INTENTS,
  INTENSITY_LEVELS,
  HELPLINE_RESOURCES,
} from "../constants/domain.js";
import { runFastPreFilter, checkSafetyTiers } from "./preFilterService.js";
import * as intakeRepo from "../repositories/intakeRepo.js";

const TIER_RANK = { green: 0, amber: 1, red: 2 };

const INTAKE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    safetyTier: { type: Type.STRING, enum: ["green", "amber", "red"] },
    reasonCode: { type: Type.STRING },
    emotion: { type: Type.STRING, enum: EMOTIONS },
    topic: { type: Type.STRING, enum: SAFE_TOPIC_IDS },
    language: { type: Type.STRING, enum: LANGUAGES },
    intent: { type: Type.STRING, enum: INTENTS },
    intensity: { type: Type.STRING, enum: ["1", "2", "3"] },
    safeSummary: { type: Type.STRING },
  },
  required: [
    "safetyTier",
    "reasonCode",
    "emotion",
    "topic",
    "language",
    "intent",
    "intensity",
    "safeSummary",
  ],
};

function httpError(statusCode, message, extra = {}) {
  const err = new Error(message);
  err.statusCode = statusCode;
  Object.assign(err, extra);
  return err;
}

function strictestTier(tierA, tierB) {
  return TIER_RANK[tierA] >= TIER_RANK[tierB] ? tierA : tierB;
}

function sanitizeAiResult(raw) {
  const intensityNum = Number(raw?.intensity);
  return {
    safetyTier: ["green", "amber", "red"].includes(raw?.safetyTier)
      ? raw.safetyTier
      : "amber",
    reasonCode:
      typeof raw?.reasonCode === "string" && raw.reasonCode.trim()
        ? raw.reasonCode.trim().slice(0, 40)
        : "AI_CLASSIFIED",
    emotion: EMOTIONS.includes(raw?.emotion) ? raw.emotion : "other",
    topic: SAFE_TOPIC_IDS.includes(raw?.topic) ? raw.topic : "general_vent",
    language: LANGUAGES.includes(raw?.language) ? raw.language : "hinglish",
    intent: INTENTS.includes(raw?.intent) ? raw.intent : "vent",
    intensity: INTENSITY_LEVELS.includes(intensityNum) ? intensityNum : 2,
    safeSummary: String(raw?.safeSummary || "").trim().slice(0, 120),
  };
}

async function callGeminiIntake(cleanText, timeoutMs = 4500) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing in environment variables");
  }

  const modelChain = [
    process.env.GEMINI_PRIMARY_MODEL,
    process.env.GEMINI_FALLBACK_MODEL,
  ].filter(Boolean);

  if (modelChain.length === 0) {
    throw new Error("GEMINI_PRIMARY_MODEL is missing in environment variables");
  }

  const ai = new GoogleGenAI({ apiKey });
  let lastError;

  for (const model of modelChain) {
    let timer;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("AI_TIMEOUT")), timeoutMs);
      });

      const request = ai.models.generateContent({
        model,
        contents: cleanText,
        config: {
          systemInstruction:
            "Classify short everyday Hinglish/Hindi/English check-ins for a non-clinical student peer-support app. " +
            "Safety tiers: " +
            "'red' = explicit self-harm, wanting to die, abuse danger, medical emergency, or under-18 user; " +
            "'amber' = ambiguous Hinglish hyperbole/sarcasm (e.g. 'exam ne maar daala', 'dimag phat raha') or unclear heavy distress; " +
            "'green' = normal everyday stress. " +
            "Intensity: '1' = light vent, '2' = tough day, '3' = very heavy emotional load (still non-clinical). " +
            "Never diagnose. Keep safeSummary under 12 neutral words with zero names, numbers, or private details.",
          responseMimeType: "application/json",
          responseSchema: INTAKE_SCHEMA,
          temperature: 0.1,
        },
      });

      request.catch(() => {});
      const response = await Promise.race([request, timeoutPromise]);
      return sanitizeAiResult(JSON.parse(response.text));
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

function buildRedResponse(intakeDoc) {
  return {
    intakeId: intakeDoc._id.toString(),
    safetyTier: "red",
    reasonCode: intakeDoc.reasonCode,
    message:
      "Yeh peer chat is situation ke liye safe replacement nahi hai. Please abhi kisi trusted adult ya verified helpline se connect karein.",
    resources: HELPLINE_RESOURCES,
  };
}

export async function analyzeIntake({ userId, text, stressBefore }) {
  if (!Number.isInteger(stressBefore) || stressBefore < 1 || stressBefore > 5) {
    throw httpError(400, "stressBefore must be an integer between 1 and 5.");
  }

  const regexTier = checkSafetyTiers(text);
  if (regexTier.tier === "red") {
    const escalated = await intakeRepo.createIntakeCheck({
      userId,
      safetyTier: "red",
      reasonCode: regexTier.reasonCode,
      status: "escalated",
      stressBefore,
    });
    return buildRedResponse(escalated);
  }

  const filterResult = runFastPreFilter(text, { maxLength: 300 });
  if (filterResult.blocked) {
    throw httpError(400, filterResult.userHint, {
      reasonCode: filterResult.reasonCode,
    });
  }

  let aiResult;
  try {
    aiResult = await callGeminiIntake(filterResult.cleanText);
  } catch (err) {
    console.error("Intake AI failed:", err.message);
    if (regexTier.tier === "amber") {
      aiResult = sanitizeAiResult({
        safetyTier: "amber",
        reasonCode: regexTier.reasonCode,
        emotion: "stressed",
        topic: "general_vent",
        language: "hinglish",
        intent: "vent",
        intensity: "2",
        safeSummary: "User reported heavy everyday stress.",
      });
    } else {
      throw httpError(
        503,
        "Safety intake check abhi busy hai — kripya kuch seconds baad dobara try karein."
      );
    }
  }

  const finalTier = strictestTier(regexTier.tier, aiResult.safetyTier);
  const finalReason =
    finalTier === regexTier.tier && regexTier.tier !== "green"
      ? regexTier.reasonCode
      : aiResult.reasonCode;

  const status =
    finalTier === "red"
      ? "escalated"
      : finalTier === "amber"
        ? "awaiting_confirmation"
        : "ready_for_match";

  const intakeDoc = await intakeRepo.createIntakeCheck({
    userId,
    safetyTier: finalTier,
    reasonCode: finalReason,
    status,
    stressBefore,
    emotion: aiResult.emotion,
    topic: aiResult.topic,
    language: aiResult.language,
    intent: aiResult.intent,
    intensity: aiResult.intensity,
    safeSummary: finalTier === "red" ? "" : aiResult.safeSummary,
  });

  if (finalTier === "red") {
    return buildRedResponse(intakeDoc);
  }

  if (finalTier === "amber") {
    return {
      intakeId: intakeDoc._id.toString(),
      safetyTier: "amber",
      prompt:
        "Lagta hai abhi kaafi heavy chal raha hai. Kya sach mein khud ko hurt karne ka khayal aa raha hai, ya sirf frustration hai?",
      options: [
        { isInDistress: false, label: "Sirf frustration hai" },
        { isInDistress: true, label: "Haan, sach mein help chahiye" },
      ],
    };
  }

  return {
    intakeId: intakeDoc._id.toString(),
    safetyTier: "green",
    status: intakeDoc.status,
    contextCard: {
      topic: intakeDoc.topic,
      emotion: intakeDoc.emotion,
      language: intakeDoc.language,
      intent: intakeDoc.intent,
      intensity: intakeDoc.intensity,
      safeSummary: intakeDoc.safeSummary,
    },
  };
}

export async function confirmAmberIntake({ userId, intakeId, isInDistress }) {
  if (!mongoose.isValidObjectId(intakeId)) {
    throw httpError(400, "Valid intakeId is required.");
  }
  if (typeof isInDistress !== "boolean") {
    throw httpError(400, "isInDistress must be true or false.");
  }

  const updated = await intakeRepo.resolveAmberCheckAtomic({
    intakeId,
    userId,
    nextTier: isInDistress ? "red" : "green",
    nextStatus: isInDistress ? "escalated" : "green_confirmed",
    reasonCode: isInDistress ? "AMBER_CONFIRMED_CRISIS" : "AMBER_CLEARED_FRUSTRATION",
  });

  if (!updated) {
    throw httpError(
      404,
      "Pending confirmation not found, expired, or already handled."
    );
  }

  if (isInDistress) {
    return buildRedResponse(updated);
  }

  return {
    intakeId: updated._id.toString(),
    safetyTier: "green",
    status: updated.status,
    contextCard: {
      topic: updated.topic,
      emotion: updated.emotion,
      language: updated.language,
      intent: updated.intent,
      intensity: updated.intensity,
      safeSummary: updated.safeSummary,
    },
  };
}
