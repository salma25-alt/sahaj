import mongoose from "mongoose";
import {
  SAFE_TOPIC_IDS,
  AGE_BRACKETS,
  LANGUAGES,
} from "../constants/domain.js";

export const AVATAR_IDS = [
  "minimal_default",
  "tea_cup",
  "calm_leaf",
  "soft_cloud",
  "crescent_moon",
  "origami_boat",
  "mountain_peak",
  "lotus_bloom",
  "rain_drop",
  "warm_sun",
  "pine_tree",
  "paper_plane",
];

const userSchema = new mongoose.Schema(
  {
    emailHash: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    anonymousAlias: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 24,
    },
    avatarId: {
      type: String,
      enum: AVATAR_IDS,
      default: "minimal_default",
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    isAdultConfirmed: {
      type: Boolean,
      required: true,
      validate: {
        validator: (value) => value === true,
        message: "Only 18+ users can join this platform.",
      },
    },
    preferredLanguage: {
      type: String,
      enum: LANGUAGES,
      default: "hinglish",
    },
    ageBracket: {
      type: String,
      enum: AGE_BRACKETS,
      required: true,
    },
    canSupportTopics: {
      type: [{ type: String, enum: SAFE_TOPIC_IDS }],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 3,
        message: "You can select at most 3 support topics.",
      },
    },
    openToGeneralListen: {
      type: Boolean,
      default: false,
    },
    listenerQuizPassedAt: {
      type: Date,
      default: null,
    },
    completedListenerChats: {
      type: Number,
      default: 0,
    },
    isTrustedListener: {
      type: Boolean,
      default: false,
    },
    verifiedListeningMinutes: {
      type: Number,
      default: 0,
    },
    ratingSum: {
      type: Number,
      default: 0,
    },
    ratingCount: {
      type: Number,
      default: 0,
    },
    ratingAvg: {
      type: Number,
      default: null,
    },
    distinctFlaggedSessions: {
      type: Number,
      default: 0,
    },
    cooldownUntil: {
      type: Date,
      default: null,
    },
    liveMode: {
      type: String,
      enum: ["need_support", "ready_to_listen", "offline"],
      default: "offline",
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

userSchema.index({
  liveMode: 1,
  isOnline: 1,
  preferredLanguage: 1,
  ageBracket: 1,
  canSupportTopics: 1,
});

export const User = mongoose.model("User", userSchema);
