import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ChatSession",
      required: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    senderType: {
      type: String,
      enum: ["user", "ai"],
      default: "user",
    },
    senderAlias: { type: String, required: true, maxlength: 32 },
    text: { type: String, required: true, maxlength: 700 },
    retracted: { type: Boolean, default: false },
    checkedByAi: { type: Boolean, default: false },
  },
  { timestamps: true }
);

messageSchema.index({ sessionId: 1, createdAt: 1 });

export const Message = mongoose.model("Message", messageSchema);
