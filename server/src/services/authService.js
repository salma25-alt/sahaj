import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  LISTENER_QUIZ,
  QUIZ_PASS_SCORE,
  SAFE_TOPIC_IDS,
  AGE_BRACKETS,
  LANGUAGES,
} from "../constants/domain.js";
import { User } from "../models/User.js";
import {
  normalizeEmail,
  hashEmail,
  generateOtp,
  hashOtp,
  safeCompareHex,
} from "./cryptoService.js";
import { sendOtpEmail } from "./mailService.js";
import * as userRepo from "../repositories/userRepo.js";

function httpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function getJwtSecret() {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing in environment variables");
  }
  return process.env.JWT_SECRET;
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

function signAccessToken(userId) {
  return jwt.sign({ sub: userId, purpose: "access" }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
}

export async function requestEmailOtp(rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (!isAllowedEmail(email)) {
    throw httpError(400, "Please use a valid college email address.");
  }

  const emailHash = hashEmail(email);
  const existingUser = await userRepo.existsUserByEmailHash(emailHash);
  if (existingUser) {
    throw httpError(409, "An account with this college email already exists.");
  }

  const existingOtp = await userRepo.findOtpByEmailHash(emailHash);
  if (existingOtp && Date.now() - existingOtp.updatedAt.getTime() < 30_000) {
    throw httpError(429, "Please wait 30 seconds before requesting another OTP.");
  }

  const otp = generateOtp();
  const otpHash = hashOtp(emailHash, otp);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await userRepo.upsertOtp({ emailHash, otpHash, expiresAt });
  await sendOtpEmail({ toEmail: email, otp });

  return { message: "Verification code sent.", expiresInSeconds: 600 };
}

export async function verifyEmailOtp({ rawEmail, otp }) {
  const email = normalizeEmail(rawEmail);
  if (!email || !/^\d{6}$/.test(String(otp || "").trim())) {
    throw httpError(400, "Valid email and 6-digit OTP are required.");
  }

  const emailHash = hashEmail(email);
  const record = await userRepo.findOtpByEmailHash(emailHash);

  if (!record || record.expiresAt < new Date()) {
    throw httpError(400, "OTP expired or not found. Please request a new one.");
  }

  if (record.attempts >= record.maxAttempts) {
    await userRepo.deleteOtpByEmailHash(emailHash);
    throw httpError(429, "Too many invalid attempts. Please request a new OTP.");
  }

  const candidateHash = hashOtp(emailHash, otp);
  if (!safeCompareHex(record.otpHash, candidateHash)) {
    const nextAttempts = record.attempts + 1;
    if (nextAttempts >= record.maxAttempts) {
      await userRepo.deleteOtpByEmailHash(emailHash);
      throw httpError(429, "Too many invalid attempts. Please request a new OTP.");
    }
    await userRepo.incrementOtpAttempts(emailHash);
    throw httpError(
      400,
      `Invalid OTP. ${record.maxAttempts - nextAttempts} attempts left.`
    );
  }

  await userRepo.deleteOtpByEmailHash(emailHash);

  const registrationToken = jwt.sign(
    { emailHash, purpose: "register" },
    getJwtSecret(),
    { expiresIn: "15m" }
  );

  return { registrationToken, expiresInSeconds: 900 };
}

export async function registerUser({
  registrationToken,
  password,
  anonymousAlias,
  isAdultConfirmed,
  preferredLanguage = "hinglish",
  ageBracket,
  canSupportTopics = [],
  openToGeneralListen = false,
}) {
  if (!registrationToken) {
    throw httpError(401, "Missing email verification token.");
  }

  let payload;
  try {
    payload = jwt.verify(registrationToken, getJwtSecret());
  } catch {
    throw httpError(401, "Verification token is invalid or expired.");
  }

  if (payload.purpose !== "register" || !payload.emailHash) {
    throw httpError(401, "Invalid verification token purpose.");
  }

  if (isAdultConfirmed !== true) {
    throw httpError(400, "You must confirm that you are 18 or older.");
  }

  if (typeof password !== "string" || password.length < 8) {
    throw httpError(400, "Password must be at least 8 characters.");
  }

  if (!AGE_BRACKETS.includes(ageBracket)) {
    throw httpError(400, "Invalid age bracket.");
  }

  if (!LANGUAGES.includes(preferredLanguage)) {
    throw httpError(400, "Invalid language selection.");
  }

  if (
    !Array.isArray(canSupportTopics) ||
    canSupportTopics.length > 3 ||
    canSupportTopics.some((t) => !SAFE_TOPIC_IDS.includes(t))
  ) {
    throw httpError(400, "Select up to 3 valid everyday support topics.");
  }

  const alreadyExists = await userRepo.existsUserByEmailHash(payload.emailHash);
  if (alreadyExists) {
    throw httpError(409, "Account already exists.");
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await userRepo.createUser({
    emailHash: payload.emailHash,
    passwordHash,
    anonymousAlias,
    isAdultConfirmed: true,
    preferredLanguage,
    ageBracket,
    canSupportTopics: [...new Set(canSupportTopics)],
    openToGeneralListen: Boolean(openToGeneralListen),
  });

  return {
    token: signAccessToken(user._id.toString()),
    user: toPublicUser(user),
  };
}

export async function loginUser({ rawEmail, password }) {
  const email = normalizeEmail(rawEmail);
  if (!email || typeof password !== "string" || !password) {
    throw httpError(400, "Email and password are required.");
  }

  const emailHash = hashEmail(email);
  const user = await userRepo.findUserByEmailHashWithPassword(emailHash);
  if (!user) {
    throw httpError(401, "Invalid email or password.");
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw httpError(401, "Invalid email or password.");
  }

  return {
    token: signAccessToken(user._id.toString()),
    user: toPublicUser(user),
  };
}

export async function getCurrentUser(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw httpError(404, "User not found.");
  }
  return toPublicUser(user);
}

export function getPublicListenerQuiz() {
  return {
    passScore: QUIZ_PASS_SCORE,
    questions: LISTENER_QUIZ.map(({ id, scenario, options }) => ({
      id,
      scenario,
      options,
    })),
  };
}

export async function submitListenerQuiz(userId, answers) {
  if (!answers || typeof answers !== "object") {
    throw httpError(400, "Quiz answers object is required.");
  }

  let score = 0;
  for (const question of LISTENER_QUIZ) {
    if (answers[question.id] === question.correctOptionId) {
      score += 1;
    }
  }

  const passed = score >= QUIZ_PASS_SCORE;
  if (!passed) {
    return {
      passed: false,
      score,
      total: LISTENER_QUIZ.length,
      message: "You need all 3 scenarios right to unlock listening mode. Try again!",
    };
  }

  const updatedUser = await userRepo.markListenerQuizPassed(userId);
  if (!updatedUser) {
    throw httpError(404, "User not found.");
  }

  return {
    passed: true,
    score,
    total: LISTENER_QUIZ.length,
    listenerQuizPassedAt: updatedUser.listenerQuizPassedAt,
  };
}

export async function updateLiveMode(userId, liveMode) {
  if (!["need_support", "ready_to_listen", "offline"].includes(liveMode)) {
    throw httpError(
      400,
      "liveMode must be need_support, ready_to_listen, or offline."
    );
  }

  const user = await userRepo.findUserById(userId);
  if (!user) {
    throw httpError(404, "User not found.");
  }

  if (liveMode === "ready_to_listen") {
    if (!user.listenerQuizPassedAt) {
      throw httpError(
        403,
        "Please pass the 3-question Listener Quiz before going live as a listener."
      );
    }
    if (user.cooldownUntil && user.cooldownUntil > new Date()) {
      throw httpError(
        403,
        "Your listener mode is temporarily on cooldown. You can still seek support."
      );
    }
  }

  await userRepo.setUserLiveMode(userId, liveMode);
  const refreshed = await User.findById(userId);
  return { user: toPublicUser(refreshed) };
}
