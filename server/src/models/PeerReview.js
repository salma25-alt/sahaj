import mongoose from "mongoose";

export const REVIEW_TAG_IDS = [
  "good_listener",
  "calm_vibe",
  "empathetic",
  "no_judgment",
  "helpful",
  "respectful",
];

const peerReviewSchema = new mongoose.Schema(
  {
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChatSession",
      required: true,
      index: true,
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    targetRole: {
      type: String,
      enum: ["listener", "seeker"],
      required: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 400,
      default: "",
    },
    tags: {
      type: [{ type: String, enum: REVIEW_TAG_IDS }],
      default: [],
      validate: {
        validator: (arr) => arr.length <= 4,
        message: "Select up to 4 tags.",
      },
    },
    topic: {
      type: String,
      default: "general_vent",
    },
  },
  { timestamps: true }
);

peerReviewSchema.index({ sessionId: 1, reviewerId: 1 }, { unique: true });
peerReviewSchema.index({ targetUserId: 1, updatedAt: -1 });

export const PeerReview = mongoose.model("PeerReview", peerReviewSchema);
