import { GoogleGenAI, Type } from "@google/genai";

const SHADOW_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    flagged: { type: Type.BOOLEAN },
    severity: { type: Type.STRING, enum: ["none", "low", "medium", "high"] },
    category: {
      type: Type.STRING,
      enum: ["none", "crisis", "grooming", "coercion", "pii_bypass", "harassment"],
    },
    flaggedMessageIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ["flagged", "severity", "category", "flaggedMessageIds"],
};

const FALLBACK_ICEBREAKERS = [
  "Aaj ka din ek word mein batana ho toh kya hoga?",
  "Is situation mein sabse thaka dene wala part kya lag raha hai?",
  "Agar ek chhota break mil jaaye abhi, toh kya karna pasand karoge?",
];

async function callGeminiWithFallback(config, contents, timeoutMs = 5000) {
  const apiKey = process.env.GEMINI_API_KEY;
  const modelChain = [
    process.env.GEMINI_PRIMARY_MODEL,
    process.env.GEMINI_FALLBACK_MODEL,
  ].filter(Boolean);

  if (!apiKey || modelChain.length === 0) {
    throw new Error("GEMINI_CONFIG_MISSING");
  }

  const ai = new GoogleGenAI({ apiKey });
  let lastError;

  for (const model of modelChain) {
    let timer;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("AI_TIMEOUT")), timeoutMs);
      });
      const request = ai.models.generateContent({ model, contents, config });
      request.catch(() => {});
      const response = await Promise.race([request, timeoutPromise]);
      return String(response.text || "").trim();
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

export async function runShadowBatchModeration(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return { flagged: false, severity: "none", category: "none", flaggedMessageIds: [] };
  }

  const validIds = new Set(messages.map((m) => m._id.toString()));
  const transcript = messages
    .map((m) => `[id=${m._id.toString()}] ${m.senderAlias}: ${m.text}`)
    .join("\n");

  const text = await callGeminiWithFallback(
    {
      systemInstruction:
        "You are an asynchronous background safety auditor for a non-clinical Indian college peer-support chat (Hinglish/Hindi/English). " +
        "Flag ONLY real risk across these messages: 'crisis' (self-harm/suicide/imminent danger), 'grooming' (romantic/sexual pressure or off-platform luring), " +
        "'coercion' (emotional manipulation/guilt-tripping), 'pii_bypass' (clever phone/social handle leaks), or 'harassment' (bullying/slurs). " +
        "Allow normal venting, Hinglish sarcasm about exams, and empathetic listening. " +
        "Return flaggedMessageIds strictly from the [id=...] values provided.",
      responseMimeType: "application/json",
      responseSchema: SHADOW_SCHEMA,
      temperature: 0.1,
    },
    transcript,
    5500
  );

  const parsed = JSON.parse(text);
  const flaggedMessageIds = Array.isArray(parsed.flaggedMessageIds)
    ? parsed.flaggedMessageIds.filter((id) => validIds.has(String(id)))
    : [];

  return {
    flagged: Boolean(parsed.flagged) && parsed.category !== "none",
    severity: ["none", "low", "medium", "high"].includes(parsed.severity)
      ? parsed.severity
      : "none",
    category: [
      "none",
      "crisis",
      "grooming",
      "coercion",
      "pii_bypass",
      "harassment",
    ].includes(parsed.category)
      ? parsed.category
      : "none",
    flaggedMessageIds,
  };
}

export async function generateIcebreaker(sharedContextCard) {
  const hint = sharedContextCard?.topic
    ? `Topic: ${sharedContextCard.topic}, Intent: ${sharedContextCard.intent}, Language: ${sharedContextCard.language || "hinglish"}.`
    : "Language: hinglish everyday college check-in.";

  try {
    const prompt = await callGeminiWithFallback(
      {
        systemInstruction:
          "Generate ONE gentle, non-clinical conversation starter question (max 16 words) for two Indian college students in a peer-support chat after a quiet pause. " +
          hint +
          " No advice, no therapy talk, warm casual tone. Output only the question.",
        temperature: 0.7,
      },
      "Suggest one gentle prompt.",
      2500
    );
    if (prompt) return prompt.slice(0, 140);
  } catch {
    // Fallback stays calm and zero-cost
  }

  return FALLBACK_ICEBREAKERS[
    Math.floor(Math.random() * FALLBACK_ICEBREAKERS.length)
  ];
}
