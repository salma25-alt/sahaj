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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pickValid(allowed, candidates, fallback) {
  for (const c of candidates) {
    if (allowed.includes(c)) return c;
  }
  return fallback;
}

function extractErrorStatus(err) {
  const direct = Number(err?.status ?? err?.code ?? err?.response?.status);
  if (Number.isFinite(direct) && direct >= 100 && direct < 600) return direct;
  const msg = String(err?.message || "");
  const match = msg.match(/"code"\s*:\s*(\d{3})|\b(404|429|500|502|503|504)\b/);
  return match ? Number(match[1] || match[2]) : null;
}

function isRetryableAiError(err) {
  if (err instanceof SyntaxError) return true;
  const status = extractErrorStatus(err);
  if ([404, 429, 500, 502, 503, 504].includes(status)) return true;
  const msg = String(err?.message || "").toLowerCase();
  return (
    msg.includes("ai_timeout") ||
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

function parseJsonLoose(rawText) {
  const trimmed = String(rawText || "").trim();
  const unwrapped = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  return JSON.parse(unwrapped);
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

function buildLocalFallback(cleanText, stressBefore, tier = "green", reasonCode = "LOCAL_FALLBACK_AI_BUSY") {
  const lower = String(cleanText || "").toLowerCase();

  let topic = "general_vent";
  let safeSummary = "User is feeling stressed and wants someone to listen.";

  if (/\b(exam|exams|backlog|padhai|study|studies|marks|result|assignment|test|college)\b/.test(lower)) {
    topic = pickValid(SAFE_TOPIC_IDS, ["exam_stress", "exams", "academics", "academic_stress", "study_stress", "studies"], "general_vent");
    safeSummary = "User wants to talk about study or exam stress.";
  } else if (/\b(lonely|alone|akela|akeli|hostel|roommate|friend|friends|miss)\b/.test(lower)) {
    topic = pickValid(SAFE_TOPIC_IDS, ["loneliness", "hostel_life", "hostel", "friendship", "social"], "general_vent");
    safeSummary = "User is feeling lonely and wants someone to listen.";
  } else if (/\b(family|ghar|parents|mummy|papa|home|rishtedar)\b/.test(lower)) {
    topic = pickValid(SAFE_TOPIC_IDS, ["family_pressure", "family", "home"], "general_vent");
    safeSummary = "User wants to talk about something going on at home.";
  } else if (/\b(breakup|relationship|partner|love|pyaar|gf|bf|crush|ex)\b/.test(lower)) {
    topic = pickValid(SAFE_TOPIC_IDS, ["relationships", "relationship", "breakup"], "general_vent");
    safeSummary = "User wants to talk through a relationship worry.";
  } else if (/\b(job|career|placement|placements|internship|future|interview|package)\b/.test(lower)) {
    topic = pickValid(SAFE_TOPIC_IDS, ["career", "career_anxiety", "placements", "placement", "future"], "general_vent");
    safeSummary = "User feels worried about career or future plans.";
  } else if (/\b(sleep|neend|insomnia|tired|thak|exhausted|burnout)\b/.test(lower)) {
    topic = pickValid(SAFE_TOPIC_IDS, ["burnout", "sleep", "fatigue", "exhaustion"], "general_vent");
    safeSummary = "User feels tired or overwhelmed right now.";
  }

  let emotion = pickValid(EMOTIONS, ["stressed", "overwhelmed"], "other");
  if (/\b(akela|akeli|lonely|alone)\b/.test(lower)) {
    emotion = pickValid(EMOTIONS, ["lonely", "sad", "stressed"], "other");
  } else if (/\b(gussa|angry|frustrated|irritated|chidh)\b/.test(lower)) {
    emotion = pickValid(EMOTIONS, ["frustrated", "angry", "stressed"], "other");
  } else if (/\b(darr|scared|anxious|anxiety|nervous|panic|tension|worry|worried)\b/.test(lower)) {
    emotion = pickValid(EMOTIONS, ["anxious", "worried", "stressed"], "other");
  } else if (/\b(sad|rona|cry|dukhi|low|down|hurt)\b/.test(lower)) {
    emotion = pickValid(EMOTIONS, ["sad", "low", "stressed"], "other");
  } else if (/\b(tired|thak|exhausted|burnout|drain|drained)\b/.test(lower)) {
    emotion = pickValid(EMOTIONS, ["exhausted", "tired", "overwhelmed", "stressed"], "other");
  }

  let language = pickValid(LANGUAGES, ["hinglish"], "english");
  if (/[\u0900-\u097F]/.test(cleanText)) {
    language = pickValid(LANGUAGES, ["hindi", "hinglish"], "hinglish");
  } else if (!/\b(aaj|mera|meri|mujhe|nahi|bahut|bahot|thoda|kyu|kyun|yaar|lag|raha|rahi|hoon|hun|hai|karna|chahiye|ghar|akela|akeli|padhai|neend|pareshan|dimag|baar|kuch|sab)\b/.test(lower)) {
    language = pickValid(LANGUAGES, ["english", "hinglish"], "hinglish");
  }

  const intensity = stressBefore >= 4 ? "3" : stressBefore === 3 ? "2" : "1";

  return sanitizeAiResult({
    safetyTier: tier,
    reasonCode,
    emotion,
    topic,
    language,
    intent: pickValid(INTENTS, ["vent"], "vent"),
    intensity,
    safeSummary,
  });
}

async function callGeminiIntake(cleanText, timeoutMs = 6500) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing in environment variables");
  }

  const modelChain = [
    ...new Set([
      process.env.GEMINI_PRIMARY_MODEL,
      process.env.GEMINI_FALLBACK_MODEL,
    ].filter(Boolean)),
  ];

  if (modelChain.length === 0) {
    throw new Error("GEMINI_PRIMARY_MODEL is missing in environment variables");
  }

  const ai = new GoogleGenAI({ apiKey });
  const deadModels = new Set();
  let lastError;

  // Pass 0 tries primary -> fallback immediately; Pass 1 does one quick retry after 500ms if transient errors hit.
  for (let pass = 0; pass < 2; pass++) {
    if (pass === 1) {
      const remaining = modelChain.filter((m) => !deadModels.has(m));
      if (remaining.length === 0) break;
      await sleep(500);
    }

    for (const model of modelChain) {
      if (deadModels.has(model)) continue;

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
        return sanitizeAiResult(parseJsonLoose(response.text));
      } catch (err) {
        lastError = err;
        const status = extractErrorStatus(err);
        console.warn(
          `Intake AI model "${model}" failed (pass ${pass + 1}, status ${status ?? "unknown"}): ${String(err?.message || "").slice(0, 180)}`
        );
        if (status === 404) {
          deadModels.add(model);
        }
        if (!isRetryableAiError(err)) {
          throw err;
        }
      } finally {
        clearTimeout(timer);
      }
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
    console.warn(
      "Intake AI unavailable, using local safe fallback:",
      String(err?.message || "").slice(0, 200)
    );
    aiResult =
      regexTier.tier === "amber"
        ? buildLocalFallback(
            filterResult.cleanText,
            stressBefore,
            "amber",
            regexTier.reasonCode
          )
        : buildLocalFallback(
            filterResult.cleanText,
            stressBefore,
            "green",
            "LOCAL_FALLBACK_AI_BUSY"
          );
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
