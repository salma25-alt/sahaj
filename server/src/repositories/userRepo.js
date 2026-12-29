import { EmailOtp } from "../models/EmailOtp.js";
import { User } from "../models/User.js";

export function findOtpByEmailHash(emailHash) {
  return EmailOtp.findOne({ emailHash });
}

export function upsertOtp({ emailHash, otpHash, expiresAt }) {
  return EmailOtp.findOneAndUpdate(
    { emailHash },
    { $set: { otpHash, attempts: 0, maxAttempts: 5, expiresAt } },
    { upsert: true }
  );
}

export function incrementOtpAttempts(emailHash) {
  return EmailOtp.updateOne({ emailHash }, { $inc: { attempts: 1 } });
}

export function deleteOtpByEmailHash(emailHash) {
  return EmailOtp.deleteOne({ emailHash });
}

export function existsUserByEmailHash(emailHash) {
  return User.exists({ emailHash });
}

export function findUserByEmailHashWithPassword(emailHash) {
  return User.findOne({ emailHash }).select("+passwordHash");
}

export function findUserById(userId) {
  return User.findById(userId);
}

export function createUser(data) {
  return User.create(data);
}

export async function markListenerQuizPassed(userId) {
  const user = await User.findById(userId);
  if (!user) return null;
  if (!user.listenerQuizPassedAt) {
    user.listenerQuizPassedAt = new Date();
    await user.save();
  }
  return user;
}
export function setUserLiveMode(userId, liveMode) {
  return User.findByIdAndUpdate(
    userId,
    {
      $set: {
        liveMode,
        isOnline: liveMode !== "offline",
        lastSeenAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );
}
