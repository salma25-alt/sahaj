import {
  SAFE_TOPIC_IDS,
  AGE_BRACKETS,
  LANGUAGES,
} from "../constants/domain.js";
import { User, AVATAR_IDS } from "../models/User.js";
import { EmailOtp } from "../models/EmailOtp.js";
import {
  normalizeEmail,
  hashEmail,
  generateOtp,
  hashOtp,
  safeCompareHex,
} from "./cryptoService.js";
import { sendOtpEmail } from "./mailService.js";

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function isAllowedEmail(normalizedEmail) {
  const basicFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!basicFormat.test(normalizedEmail)) return false;

  const allowAnyInDev =
    process.env.ALLOW_ANY_EMAIL_IN_DEV === "true" &&
    process.env.NODE_ENV !== "production";
  if (allowAnyInDev) return true;

  const domain = normalizedEmail.split("@")[1];
  const allowedDomains = (
    process.env.ALLOWED_EMAIL_DOMAINS || ".ac.in,.edu,.edu.in"
  )
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  return allowedDomains.some((suffix) => domain.endsWith(suffix));
}

function containsPii(rawText) {
  const text = String(rawText || "").replace(/[\u200B-\u200D\uFEFF]/g, "");
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/i.test(text)) return true;
  if (/@[a-z0-9._]{2,}/i.test(text)) return true;
  if (
    /(https?:\/\/|www\.|t\.me\/|wa\.me\/|\b[a-z0-9-]+\.(com|in|org|net|io|me|co|edu)\b)/i.test(
      text
    )
  ) {
    return true;
  }
  const compactDigits = text.replace(/[\s\-().+]/g, "");
  if (/\d{8,}/.test(compactDigits)) return true;
  return false;
}

function toPublicUser(user) {
  return {
    id: user._id.toString(),
    anonymousAlias: user.anonymousAlias,
    avatarId: user.avatarId || "minimal_default",
    bio: user.bio || "",
    preferredLanguage: user.preferredLanguage,
    ageBracket: user.ageBracket,
    canSupportTopics: user.canSupportTopics,
    openToGeneralListen: user.openToGeneralListen,
    listenerQuizPassedAt: user.listenerQuizPassedAt,
    completedListenerChats: user.completedListenerChats,
    isTrustedListener: user.isTrustedListener,
    verifiedListeningMinutes: user.verifiedListeningMinutes,
    ratingAvg:
      user.ratingCount > 0 && user.ratingAvg != null
        ? Number(user.ratingAvg.toFixed(1))
        : null,
    ratingCount: user.ratingCount || 0,
    cooldownUntil: user.cooldownUntil,
    liveMode: user.liveMode,
  };
}

export async function updateProfile(userId, body = {}) {
  const updates = {};

  if (Object.prototype.hasOwnProperty.call(body, "anonymousAlias")) {
    const cleanAlias = String(body.anonymousAlias || "").trim();
    if (cleanAlias.length < 3 || cleanAlias.length > 20) {
      throw httpError(400, "Nickname must be between 3 and 20 characters.");
    }
    if (containsPii(cleanAlias)) {
      throw httpError(
        400,
        "Safety check: nickname cannot include phone numbers, emails, links, or @handles."
      );
    }
    updates.anonymousAlias = cleanAlias;
  }

  if (Object.prototype.hasOwnProperty.call(body, "avatarId")) {
    if (!AVATAR_IDS.includes(body.avatarId)) {
      throw httpError(400, "Please choose one of the built-in calm avatars.");
    }
    updates.avatarId = body.avatarId;
  }

  if (Object.prototype.hasOwnProperty.call(body, "bio")) {
    const cleanBio = String(body.bio || "").trim();
    if (cleanBio.length > 120) {
      throw httpError(400, "Bio must be 120 characters or fewer.");
    }
    if (cleanBio && containsPii(cleanBio)) {
      throw httpError(
        400,
        "Safety check: bio cannot include phone numbers, emails, links, or @handles."
      );
    }
    updates.bio = cleanBio;
  }

  if (Object.prototype.hasOwnProperty.call(body, "preferredLanguage")) {
    if (!LANGUAGES.includes(body.preferredLanguage)) {
      throw httpError(400, "Invalid language selection.");
    }
    updates.preferredLanguage = body.preferredLanguage;
  }

  if (Object.prototype.hasOwnProperty.call(body, "ageBracket")) {
    if (!AGE_BRACKETS.includes(body.ageBracket)) {
      throw httpError(400, "Invalid age bracket.");
    }
    updates.ageBracket = body.ageBracket;
  }

  if (Object.prototype.hasOwnProperty.call(body, "canSupportTopics")) {
    const list = body.canSupportTopics;
    if (
      !Array.isArray(list) ||
      list.length < 1 ||
      list.length > 3 ||
      list.some((t) => !SAFE_TOPIC_IDS.includes(t))
    ) {
      throw httpError(400, "Select 1 to 3 valid everyday support topics.");
    }
    updates.canSupportTopics = [...new Set(list)];
  }

  if (Object.prototype.hasOwnProperty.call(body, "openToGeneralListen")) {
    updates.openToGeneralListen = Boolean(body.openToGeneralListen);
  }

  if (Object.keys(updates).length === 0) {
    throw httpError(400, "No valid profile fields provided to update.");
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: updates },
    { returnDocument: "after", runValidators: true }
  );

  if (!updated) {
    throw httpError(404, "User not found.");
  }

  return { user: toPublicUser(updated) };
}

export async function requestEmailChangeOtp(userId, rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (!isAllowedEmail(email)) {
    throw httpError(400, "Please enter a valid college email address.");
  }

  const emailHash = hashEmail(email);
  const existing = await User.exists({ emailHash });
  if (existing) {
    throw httpError(
      409,
      "This college email is already linked to an account."
    );
  }

  const existingOtp = await EmailOtp.findOne({ emailHash });
  if (
    existingOtp &&
    existingOtp.updatedAt &&
    Date.now() - existingOtp.updatedAt.getTime() < 30_000
  ) {
    throw httpError(
      429,
      "Please wait 30 seconds before requesting another OTP."
    );
  }

  const otp = generateOtp();
  const otpHash = hashOtp(emailHash, otp);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await EmailOtp.findOneAndUpdate(
    { emailHash },
    { $set: { emailHash, otpHash, attempts: 0, maxAttempts: 5, expiresAt } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );

  await sendOtpEmail({ toEmail: email, otp });
  return { message: "Verification code sent to your new email.", expiresInSeconds: 600 };
}

export async function verifyEmailChangeOtp(userId, { rawEmail, otp }) {
  const email = normalizeEmail(rawEmail);
  if (!email || !/^\d{6}$/.test(String(otp || "").trim())) {
    throw httpError(400, "Valid email and 6-digit OTP are required.");
  }

  const emailHash = hashEmail(email);
  const record = await EmailOtp.findOne({ emailHash });
  if (!record || record.expiresAt < new Date()) {
    throw httpError(400, "OTP expired or not found. Please request a new one.");
  }

  if (record.attempts >= record.maxAttempts) {
    await EmailOtp.deleteOne({ emailHash });
    throw httpError(429, "Too many invalid attempts. Please request a new OTP.");
  }

  const candidateHash = hashOtp(emailHash, otp);
  if (!safeCompareHex(record.otpHash, candidateHash)) {
    const nextAttempts = record.attempts + 1;
    if (nextAttempts >= record.maxAttempts) {
      await EmailOtp.deleteOne({ emailHash });
      throw httpError(429, "Too many invalid attempts. Please request a new OTP.");
    }
    await EmailOtp.updateOne({ emailHash }, { $inc: { attempts: 1 } });
    throw httpError(
      400,
      `Invalid OTP. ${record.maxAttempts - nextAttempts} attempts left.`
    );
  }

  await EmailOtp.deleteOne({ emailHash });

  const taken = await User.exists({ emailHash });
  if (taken) {
    throw httpError(409, "This college email is already linked to an account.");
  }

  try {
    const updated = await User.findByIdAndUpdate(
      userId,
      { $set: { emailHash } },
      { returnDocument: "after" }
    );
    if (!updated) throw httpError(404, "User not found.");
  } catch (err) {
    if (err.code === 11000) {
      throw httpError(409, "This college email is already linked to an account.");
    }
    throw err;
  }

  return {
    emailUpdated: true,
    message: "College email verified and securely hashed.",
  };
}
