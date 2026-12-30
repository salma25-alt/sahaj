import mongoose from "mongoose";
import {
  SAFE_TOPIC_IDS,
  LANGUAGES,
  EMOTIONS,
  INTENTS,
  INTENSITY_LEVELS,
} from "../constants/domain.js";

const contextCardSchema = new mongoose.Schema(
  {
    topic: { type: String, enum: [...SAFE_TOPIC_IDS, null], default: null },
    emotion: { type: String, enum: [...EMOTIONS, null], default: null },
    language: { type: String, enum: LANGUAGES, default: "hinglish" },
    intent: { type: String, enum: INTENTS, default: "vent" },
    intensity: { type: Number, enum: INTENSITY_LEVELS, default: 1 },
    safeSummary: { type: String, maxlength: 140, default: "" },
    sharedType: {
      type: String,
      enum: ["approved", "edited", "fresh_start", null],
      default: null,
    },
  },
  { _id: false }
);

const chatSessionSchema = new mongoose.Schema(
  {
    seekerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    listenerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    intakeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "IntakeCheck",
      required: true,
      index: true,
    },
    mode: {
      type: String,
      enum: ["peer_match", "ai_warmup"],
      default: "peer_match",
    },
    status: {
      type: String,
      enum: [
        "awaiting_card_consent",
        "active",
        "ai_warmup",
        "ended",
        "cancelled",
      ],
      required: true,
    },
    matchTier: { type: Number, min: 0, max: 4, default: 0 },
    intensity: { type: Number, enum: INTENSITY_LEVELS, required: true },
    stressBefore: { type: Number, min: 1, max: 5, required: true },
    stressAfter: { type: Number, min: 1, max: 5, default: null },
    listenerRating: { type: Number, min: 1, max: 5, default: null },
    draftContextCard: { type: contextCardSchema, default: null },
    sharedContextCard: { type: contextCardSchema, default: null },
    consentDecisionAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    extensionRequestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    extensionAcceptedBy: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      default: [],
    },
    extendedOnce: { type: Boolean, default: false },
    endedAt: { type: Date, default: null },
    endReason: {
      type: String,
      enum: [
        "completed",
        "timer_expired",
        "user_left",
        "switched",
        "safety_escalation",
        "cancelled",
        null,
      ],
      default: null,
    },
    seekerLastReadAt: { type: Date, default: null },
    listenerLastReadAt: { type: Date, default: null },
    messagesWipedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

chatSessionSchema.index(
  { listenerId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      listenerId: { $type: "objectId" },
      status: { $in: ["awaiting_card_consent", "active"] },
    },
  }
);

export const ChatSession = mongoose.model("ChatSession", chatSessionSchema);
