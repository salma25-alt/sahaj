import {
  stripInvisible,
  expandSpokenDomains,
  collapseSpacedChars,
  applyLeetspeakMap,
  hasObfuscatedPhone,
} from "./textNormalizer.js";

const EMAIL_REGEX =
  /[a-z0-9._%+-]+\s*(?:@|\[at\]|\(at\))\s*[a-z0-9.-]+\s*\.\s*[a-z]{2,}/i;
const LINK_REGEX =
  /(?:https?:\/\/|www\.|wa\.me\/|t\.me\/|bit\.ly\/|\b[a-z0-9-]+\.(?:com|in|org|net|me|io|ly)\b)/i;
const HANDLE_REGEX = /(?:^|\s)@[a-z0-9._]{3,}/i;
const SOCIAL_CUE_REGEX =
  /\b(?:insta(?:gram)?|whatsapp|telegram|snap(?:chat)?|wp\s*no|call\s*me|number\s*de|dm\s*me|id\s*de)\b/i;

// Starter non-exhaustive abuse cue list; extend locally in env/config if needed
const ABUSE_REGEX =
  /\b(?:idiot|stupid|loser|bakwas\s*band|tu\s*bekar|nikamma|nikammi|shut\s*up)\b/i;

// Red: explicit acute self-harm / emergency cues -> instant helpline bypass
const RED_CRISIS_REGEX =
  /\b(?:suicide|suicidal|kill\s*myself|end\s*my\s*life|want\s*to\s*die|marna\s*chahta|marna\s*chahti|khatam\s*kar\s*lu(?:nga|ngi)|zindagi\s*khatam|jeene\s*ka\s*mann?\s*nahi|no\s*point\s*living|self[\s-]*harm|cut\s*myself)\b/i;

// Amber: ambiguous Hinglish hyperbole / heavy phrasing -> 1-tap confirmation popup
const AMBER_CHECK_REGEX =
  /\b(?:maar\s*daal(?:a|i|ega|egi)|jaan\s*nikal\s*gayi|dimag\s*phat\s*raha|mar\s*jaunga|mar\s*jaungi|can['’]?t\s*take\s*(?:it|this)\s*anymore|give\s*up\s*on\s*everything)\b/i;

// DPDP 18+ safety net: detect self-disclosed under-18 cues
const MINOR_CUE_REGEX =
  /\b(?:i\s*am|i['’]?m|main|mein)\s*(?:1[0-7]|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)\s*(?:years?\s*old|saal\s*ka|saal\s*ki|yrs?|yo)\b/i;

export function runFastPreFilter(rawText, { maxLength = 500 } = {}) {
  const clean = stripInvisible(rawText);

  if (!clean) {
    return {
      blocked: true,
      reasonCode: "EMPTY_TEXT",
      userHint: "Khaali message nahi bhej sakte.",
    };
  }

  if (clean.length > maxLength) {
    return {
      blocked: true,
      reasonCode: "TOO_LONG",
      userHint: `Message ${maxLength} characters se chhota rakhein.`,
    };
  }

  const dotExpanded = expandSpokenDomains(clean);
  const collapsed = collapseSpacedChars(dotExpanded);
  const leetNormalized = applyLeetspeakMap(collapsed);

  // Check @handle on clean text (before "@" or numbers get altered)
  if (HANDLE_REGEX.test(clean)) {
    return {
      blocked: true,
      reasonCode: "PII_HANDLE",
      userHint: "Safety ke liye social media handle share karna allowed nahi hai.",
    };
  }

  if (EMAIL_REGEX.test(dotExpanded) || EMAIL_REGEX.test(collapsed)) {
    return {
      blocked: true,
      reasonCode: "PII_EMAIL",
      userHint: "Safety ke liye email address share karna allowed nahi hai.",
    };
  }

  if (LINK_REGEX.test(dotExpanded) || LINK_REGEX.test(leetNormalized)) {
    return {
      blocked: true,
      reasonCode: "PII_LINK",
      userHint: "Safety ke liye external links share karna allowed nahi hai.",
    };
  }

  if (hasObfuscatedPhone(clean)) {
    return {
      blocked: true,
      reasonCode: "PII_PHONE",
      userHint: "Safety ke liye phone number (digits ya words mein) share karna allowed nahi hai.",
    };
  }

  if (SOCIAL_CUE_REGEX.test(collapsed) || SOCIAL_CUE_REGEX.test(leetNormalized)) {
    return {
      blocked: true,
      reasonCode: "PII_SOCIAL_CUE",
      userHint: "Please chat ko anonymous aur is app ke andar hi rakhein.",
    };
  }

  if (ABUSE_REGEX.test(collapsed) || ABUSE_REGEX.test(leetNormalized)) {
    return {
      blocked: true,
      reasonCode: "ABUSE_FAST_PATH",
      userHint: "Please respectful tone rakhein — harsh ya insulting wording blocked hai.",
    };
  }

  return { blocked: false, cleanText: clean };
}

export function checkSafetyTiers(rawText) {
  const clean = stripInvisible(rawText);
  const collapsed = collapseSpacedChars(clean);

  if (MINOR_CUE_REGEX.test(clean) || MINOR_CUE_REGEX.test(collapsed)) {
    return { tier: "red", reasonCode: "MINOR_DETECTED" };
  }
  if (RED_CRISIS_REGEX.test(clean) || RED_CRISIS_REGEX.test(collapsed)) {
    return { tier: "red", reasonCode: "CRISIS_EXPLICIT" };
  }
  if (AMBER_CHECK_REGEX.test(clean) || AMBER_CHECK_REGEX.test(collapsed)) {
    return { tier: "amber", reasonCode: "CRISIS_AMBIGUOUS" };
  }
  return { tier: "green", reasonCode: "NONE" };
}