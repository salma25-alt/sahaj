import mongoose from "mongoose";
import {
  SAFE_TOPIC_IDS,
  LANGUAGES,
  EMOTIONS,
  INTENTS,
  INTENSITY_LEVELS,
} from "../constants/domain.js";

const intakeCheckSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    safetyTier: {
      type: String,
      enum: ["green", "amber", "red"],
      required: true,
    },
    reasonCode: { type: String, default: "NONE" },
    status: {
      type: String,
      enum: [
        "ready_for_match",
        "awaiting_confirmation",
        "green_confirmed",
        "escalated",
        "consumed",
      ],
      required: true,
    },
    stressBefore: { type: Number, min: 1, max: 5, required: true },
    emotion: { type: String, enum: EMOTIONS, default: "other" },
    topic: { type: String, enum: SAFE_TOPIC_IDS, default: "general_vent" },
    language: { type: String, enum: LANGUAGES, default: "hinglish" },
    intent: { type: String, enum: INTENTS, default: "vent" },
    intensity: { type: Number, enum: INTENSITY_LEVELS, default: 1 },
    safeSummary: { type: String, maxlength: 140, default: "" },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 15 * 60 * 1000),
    },
  },
  { timestamps: true }
);

intakeCheckSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const IntakeCheck = mongoose.model("IntakeCheck", intakeCheckSchema);
