// Removes invisible characters users/bots sometimes insert inside words
const ZERO_WIDTH_REGEX = /[\u200B-\u200D\uFEFF]/g;

const LEET_MAP = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  $: "s",
};

const NUMBER_WORD_MAP = {
  zero: "0",
  shunya: "0",
  sunya: "0",
  sifar: "0",
  one: "1",
  ek: "1",
  two: "2",
  do: "2",
  three: "3",
  teen: "3",
  tin: "3",
  four: "4",
  char: "4",
  chaar: "4",
  five: "5",
  paanch: "5",
  panch: "5",
  paach: "5",
  pach: "5",
  six: "6",
  chhe: "6",
  che: "6",
  chhah: "6",
  cheh: "6",
  chay: "6",
  seven: "7",
  saat: "7",
  sat: "7",
  saath: "7",
  sath: "7",
  eight: "8",
  aath: "8",
  ath: "8",
  aat: "8",
  nine: "9",
  nau: "9",
  naw: "9",
  no: "9",
};

export function stripInvisible(rawText) {
  return String(rawText || "").replace(ZERO_WIDTH_REGEX, "").trim();
}


export function expandSpokenDomains(text) {
  return text.replace(
    /([a-z0-9-])\s+\b(?:dot|d0t)\s*(com|in|org|net|me|io|ly)\b/gi,
    "$1.$2"
  );
}

// Collapses "i n s t a" or "w.h.a.t.s.a.p.p" -> "insta", "whatsapp"
export function collapseSpacedChars(text) {
  return text.replace(
    /(?<![a-z0-9])(?:[a-z0-9][\s._-]){2,}[a-z0-9](?![a-z0-9])/gi,
    (match) => match.replace(/[\s._-]/g, "")
  );
}

// Maps l33t characters ONLY for keyword/link checks (never before @handle checks)
export function applyLeetspeakMap(text) {
  return text.replace(/[013457$]/g, (ch) => LEET_MAP[ch] || ch);
}

export function hasObfuscatedPhone(text) {
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  let currentDigits = "";
  let spokenWordCount = 0;

  const isPhoneRun = () => {
    // Full 10-digit Indian mobile number (with optional +91 / 0 prefix)
    if (/^(?:91|0)?[6-9]\d{9}$/.test(currentDigits)) return true;
    // Any 7+ consecutive digits across chunks catches split/partial leaks
    if (currentDigits.length >= 7) return true;
    // 5+ spoken Hinglish/English digit words (e.g., "nau aath saath chhe paanch")
    if (spokenWordCount >= 5) return true;
    // Mixed spoken + digits (e.g., "nau 8 saath 6 paanch") without flagging "2026 do"
    if (spokenWordCount >= 3 && currentDigits.length >= 5) return true;
    return false;
  };

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      currentDigits += token;
      if (isPhoneRun()) return true;
    } else if (Object.hasOwn(NUMBER_WORD_MAP, token)) {
      currentDigits += NUMBER_WORD_MAP[token];
      spokenWordCount += 1;
      if (isPhoneRun()) return true;
    } else {
      currentDigits = "";
      spokenWordCount = 0;
    }
  }

  return false;
}