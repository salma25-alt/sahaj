const NUMBER_WORDS = {
  zero: "0", shunya: "0", one: "1", ek: "1", two: "2", do: "2",
  three: "3", teen: "3", four: "4", char: "4", chaar: "4",
  five: "5", paanch: "5", panch: "5", paach: "5",
  six: "6", chhe: "6", che: "6", chhah: "6", cheh: "6",
  seven: "7", saat: "7", sat: "7", saath: "7", sath: "7",
  eight: "8", aath: "8", ath: "8", nine: "9", nau: "9", no: "9",
};

function hasSpokenPhone(text) {
  const tokens = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  let digits = "";
  let spoken = 0;
  const hit = () =>
    /^(?:91|0)?[6-9]\d{9}$/.test(digits) ||
    digits.length >= 7 ||
    spoken >= 5 ||
    (spoken >= 3 && digits.length >= 5);

  for (const t of tokens) {
    if (/^\d+$/.test(t)) {
      digits += t;
      if (hit()) return true;
    } else if (Object.hasOwn(NUMBER_WORDS, t)) {
      digits += NUMBER_WORDS[t];
      spoken += 1;
      if (hit()) return true;
    } else {
      digits = "";
      spoken = 0;
    }
  }
  return false;
}

export function inspectDemoText(raw) {
  const clean = String(raw || "").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  if (!clean) return { status: "empty", title: "Type a test phrase", detail: "Runs locally in your browser — nothing is sent or saved." };

  const collapsed = clean.replace(/(?<![a-z0-9])(?:[a-z0-9][\s._-]){2,}[a-z0-9](?![a-z0-9])/gi, (m) => m.replace(/[\s._-]/g, ""));
  const dotExpanded = clean.replace(/([a-z0-9-])\s+\b(?:dot|d0t)\s*(com|in|org|net|me|io|ly)\b/gi, "$1.$2");

  if (/\b(?:i\s*am|i['’]?m|main|mein)\s*(?:1[0-7]|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)\s*(?:years?\s*old|saal\s*ka|saal\s*ki|yrs?|yo)\b/i.test(clean)) {
    return { status: "red", code: "MINOR_DETECTED", title: "RED Tier — 18+ Safety Gate", detail: "Under-18 user detected. Immediately routes to safe helpline resources (14416 / 112)." };
  }
  if (/\b(?:suicide|suicidal|kill\s*myself|end\s*my\s*life|want\s*to\s*die|marna\s*chahta|marna\s*chahti|khatam\s*kar\s*lu|self[\s-]*harm)\b/i.test(clean)) {
    return { status: "red", code: "CRISIS_EXPLICIT", title: "RED Tier — Priority Helpline Bypass", detail: "Crisis beats PII checks. Skips chat matching and displays Tele-MANAS (14416) & 112 immediately." };
  }
  if (/(?:^|\s)@[a-z0-9._]{3,}/i.test(clean)) {
    return { status: "blocked", code: "PII_HANDLE", title: "Blocked — Social Handle", detail: "Caught instantly by Fast Path regex before reaching your peer or the database." };
  }
  if (/[a-z0-9._%+-]+\s*(?:@|\[at\]|\(at\))\s*[a-z0-9.-]+\s*\.\s*[a-z]{2,}/i.test(dotExpanded)) {
    return { status: "blocked", code: "PII_EMAIL", title: "Blocked — Email Address", detail: "Obfuscated or normal email caught locally with zero AI cost." };
  }
  if (/(?:https?:\/\/|www\.|wa\.me\/|t\.me\/|bit\.ly\/|\b[a-z0-9-]+\.(?:com|in|org|net|me|io|ly)\b)/i.test(dotExpanded)) {
    return { status: "blocked", code: "PII_LINK", title: "Blocked — External Link", detail: "Spoken domains like 'example dot com' are expanded before checking." };
  }
  if (hasSpokenPhone(clean)) {
    return { status: "blocked", code: "PII_PHONE", title: "Blocked — Phone Number (Digits or Hinglish Words)", detail: "Tokenized scanner catches spoken numbers like 'nau aath saath chhe paanch' while allowing '2026 do'." };
  }
  if (/\b(?:insta(?:gram)?|whatsapp|telegram|snap(?:chat)?|call\s*me|number\s*de|dm\s*me|id\s*de)\b/i.test(collapsed)) {
    return { status: "blocked", code: "PII_SOCIAL_CUE", title: "Blocked — Off-Platform Lure / Spaced Word", detail: "Spaced words like 'i n s t a' are collapsed and blocked to protect anonymity." };
  }
  if (/\b(?:maar\s*daal(?:a|i|ega|egi)|jaan\s*nikal\s*gayi|dimag\s*phat\s*raha|mar\s*jaunga|mar\s*jaungi|give\s*up\s*on\s*everything)\b/i.test(clean)) {
    return { status: "amber", code: "CRISIS_AMBIGUOUS", title: "AMBER Tier — Hinglish Sarcasm Check", detail: "Doesn't kick the student out! Shows a gentle 1-tap check: 'Sirf frustration hai' vs 'Help chahiye'." };
  }
  return { status: "green", code: "SAFE_PASS", title: "GREEN Tier — Safe Everyday Check-In", detail: "Passes Fast Path cleanly and moves to Gemini structured intake (topic, emotion, intent, intensity)." };
}
