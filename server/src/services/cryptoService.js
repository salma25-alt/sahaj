import crypto from "node:crypto";

function getPepper() {
  const pepper = process.env.EMAIL_PEPPER;
  if (!pepper) {
    throw new Error("EMAIL_PEPPER is missing in environment variables");
  }
  return pepper;
}

export function normalizeEmail(rawEmail) {
  return String(rawEmail || "").trim().toLowerCase();
}

export function hashEmail(rawEmail) {
  const normalized = normalizeEmail(rawEmail);
  return crypto
    .createHmac("sha256", getPepper())
    .update(`email:${normalized}`)
    .digest("hex");
}

export function generateOtp() {
  // Cryptographically secure 6-digit string (100000 - 999999)
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(emailHash, otp) {
  return crypto
    .createHmac("sha256", getPepper())
    .update(`otp:${emailHash}:${String(otp).trim()}`)
    .digest("hex");
}

export function safeCompareHex(hexA, hexB) {
  if (typeof hexA !== "string" || typeof hexB !== "string") return false;
  const bufA = Buffer.from(hexA, "hex");
  const bufB = Buffer.from(hexB, "hex");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
export function hashOpaqueId(rawId) {
  return crypto
    .createHmac("sha256", getPepper())
    .update(`id:${String(rawId || "")}`)
    .digest("hex");
}
