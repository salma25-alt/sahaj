import { Message } from "../models/Message.js";

export function createMessage({
  sessionId,
  senderId = null,
  senderAlias,
  text,
  senderType = "user",
  checkedByAi = false,
}) {
  return Message.create({
    sessionId,
    senderId,
    senderAlias,
    text,
    senderType,
    checkedByAi,
  });
}

export function findMessagesForSession(sessionId, limit = 100) {
  return Message.find({ sessionId })
    .select("senderId senderAlias senderType text retracted createdAt")
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean();
}

export function findRecentUncheckedMessages(sessionId, limit = 4) {
  return Message.find({
    sessionId,
    senderType: { $ne: "ai" },
    retracted: false,
    checkedByAi: false,
  })
    .select("_id senderAlias text")
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean();
}

export function markMessagesChecked(messageIds) {
  if (!messageIds.length) return Promise.resolve();
  return Message.updateMany(
    { _id: { $in: messageIds } },
    { $set: { checkedByAi: true } }
  );
}

export function retractMessages(messageIds) {
  if (!messageIds.length) return Promise.resolve();
  return Message.updateMany(
    { _id: { $in: messageIds } },
    {
      $set: {
        retracted: true,
        checkedByAi: true,
        text: "[Message removed by safety check]",
      },
    }
  );
}

export async function wipeSessionMessages(sessionId) {
  const res = await Message.deleteMany({ sessionId });
  return res.deletedCount || 0;
}

export function countMessagesForSession(sessionId) {
  return Message.countDocuments({ sessionId });
}

export function countAllMessages() {
  return Message.countDocuments({});
}
