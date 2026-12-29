import mongoose from "mongoose";

const safetyEventSchema = new mongoose.Schema(
  {
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChatSession",
      required: true,
    },
    source: {
      type: String,
      enum: ["fast_path", "async_shadow", "user_report", "crisis_gate"],
      required: true,
    },
    reasonCode: { type: String, required: true, maxlength: 50 },
    severity: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "low",
    },
    actionTaken: {
      type: String,
      enum: ["blocked", "retracted", "escalated", "cooldown", "flagged"],
      required: true,
    },
    targetHash: { type: String, default: "" },
  },
  { timestamps: true }
);

// Prevent duplicate listener reports from the same session
safetyEventSchema.index(
  { sessionId: 1, source: 1, targetHash: 1 },
  {
    unique: true,
    partialFilterExpression: { source: "user_report" },
  }
);

export const SafetyEvent = mongoose.model("SafetyEvent", safetyEventSchema);
