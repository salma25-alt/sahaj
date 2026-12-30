import mongoose from "mongoose";
import { ChatSession } from "../models/ChatSession.js";
import { PeerReview, REVIEW_TAG_IDS } from "../models/PeerReview.js";
import { User } from "../models/User.js";
import { runFastPreFilter } from "./preFilterService.js";

export const REVIEW_TAG_LABELS = {
  good_listener: "Good listener",
  calm_vibe: "Calm vibe",
  empathetic: "Empathetic",
  no_judgment: "No judgement",
  helpful: "Helpful",
  respectful: "Respectful",
};

const GOOD_REVIEW_MIN_STARS = 4;
const CERTIFICATE_MILESTONES = [10, 20, 50];

function httpError(statusCode, message) {
  const err = new Error(message);
  err.status = statusCode;
  err.statusCode = statusCode;
  return err;
}

function getId(field) {
  if (!field) return null;
  return field._id ? field._id.toString() : field.toString();
}

export function isResumablePeerSession(session) {
  if (!session || session.mode !== "peer_match" || !session.listenerId) {
    return false;
  }
  if (session.status === "active") return true;
  if (session.status === "ended") {
    return !["safety_escalation", "switched"].includes(session.endReason);
  }
  return false;
}

export function serializeReview(doc, viewerId = "") {
  if (!doc) return null;
  const reviewerDoc =
    doc.reviewerId && typeof doc.reviewerId === "object" && doc.reviewerId._id
      ? doc.reviewerId
      : null;
  const reviewerIdStr = reviewerDoc ? reviewerDoc._id.toString() : getId(doc.reviewerId);

  return {
    id: doc._id.toString(),
    sessionId: getId(doc.sessionId),
    rating: doc.rating,
    comment: doc.comment || "",
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    topic: doc.topic || "general_vent",
    targetRole: doc.targetRole,
    reviewer: reviewerDoc
      ? {
          id: reviewerIdStr,
          alias: reviewerDoc.anonymousAlias || "Anonymous peer",
          avatarId: reviewerDoc.avatarId || "minimal_default",
        }
      : {
          id: reviewerIdStr,
          alias: "Anonymous peer",
          avatarId: "minimal_default",
        },
    isMine: Boolean(viewerId && reviewerIdStr === String(viewerId)),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function recomputeUserRating(targetUserId) {
  const oid = new mongoose.Types.ObjectId(String(targetUserId));
  const agg = await PeerReview.aggregate([
    { $match: { targetUserId: oid, rating: { $gte: 1, $lte: 5 } } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        sum: { $sum: "$rating" },
        avg: { $avg: "$rating" },
      },
    },
  ]);
  const stats = agg[0] || { count: 0, sum: 0, avg: null };
  const ratingAvg = stats.count > 0 ? Number(stats.avg.toFixed(1)) : null;

  await User.updateOne(
    { _id: oid },
    {
      $set: {
        ratingSum: stats.sum || 0,
        ratingCount: stats.count || 0,
        ratingAvg,
      },
    }
  );
  return { ratingCount: stats.count || 0, ratingAvg };
}

export async function getUniqueGoodListenerReviewCount(listenerId) {
  const oid = new mongoose.Types.ObjectId(String(listenerId));
  const [peerIds, legacyIds] = await Promise.all([
    PeerReview.distinct("reviewerId", {
      targetUserId: oid,
      targetRole: "listener",
      rating: { $gte: GOOD_REVIEW_MIN_STARS, $lte: 5 },
    }),
    ChatSession.distinct("seekerId", {
      listenerId: oid,
      mode: "peer_match",
      listenerRating: { $gte: GOOD_REVIEW_MIN_STARS, $lte: 5 },
    }),
  ]);
  const unique = new Set([
    ...peerIds.map((x) => x.toString()),
    ...legacyIds.map((x) => x.toString()),
  ]);
  return unique.size;
}

export async function upsertSessionReview({
  sessionId,
  reviewerId,
  rating,
  comment = "",
  tags = [],
}) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }

  const parsedRating = Number(rating);
  if (!Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
    throw httpError(400, "Rating must be a whole number from 1 to 5.");
  }

  const rawComment = String(comment || "").trim();
  let cleanComment = "";
  if (rawComment) {
    if (rawComment.length > 400) {
      throw httpError(400, "Review note must be 400 characters or fewer.");
    }
    const filtered = runFastPreFilter(rawComment, { maxLength: 400 });
    if (filtered.blocked) {
      throw httpError(
        400,
        filtered.userHint || "Please remove phone numbers, links, or handles from your review."
      );
    }
    cleanComment = filtered.cleanText.trim();
  }

  const cleanTags = Array.isArray(tags)
    ? [...new Set(tags.filter((t) => REVIEW_TAG_IDS.includes(t)))].slice(0, 4)
    : [];

  const session = await ChatSession.findById(sessionId);
  if (!session || session.mode !== "peer_match" || !session.listenerId) {
    throw httpError(404, "Peer chat session not found.");
  }

  const isSeeker = getId(session.seekerId) === String(reviewerId);
  const isListener = getId(session.listenerId) === String(reviewerId);
  if (!isSeeker && !isListener) {
    throw httpError(403, "Only participants of this chat can leave a review.");
  }

  const targetUserId = isSeeker ? session.listenerId : session.seekerId;
  const targetRole = isSeeker ? "listener" : "seeker";

  if (getId(targetUserId) === String(reviewerId)) {
    throw httpError(400, "You cannot review yourself.");
  }

  const card = session.sharedContextCard || session.draftContextCard || null;
  const topic = card?.topic || "general_vent";

  const saved = await PeerReview.findOneAndUpdate(
    { sessionId: session._id, reviewerId },
    {
      $set: {
        targetUserId,
        targetRole,
        rating: parsedRating,
        comment: cleanComment,
        tags: cleanTags,
        topic,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).populate("reviewerId", "anonymousAlias avatarId");

  if (targetRole === "listener") {
    await ChatSession.updateOne(
      { _id: session._id },
      { $set: { listenerRating: parsedRating } }
    );
  }

  const ratingStats = await recomputeUserRating(targetUserId);

  return {
    review: serializeReview(saved, reviewerId),
    targetRatingAvg: ratingStats.ratingAvg,
    targetRatingCount: ratingStats.ratingCount,
  };
}

export async function getMySessionReview({ sessionId, reviewerId }) {
  if (!mongoose.isValidObjectId(sessionId)) {
    throw httpError(400, "Valid sessionId is required.");
  }
  const session = await ChatSession.findById(sessionId).select("seekerId listenerId");
  if (!session) throw httpError(404, "Session not found.");
  const ok =
    getId(session.seekerId) === String(reviewerId) ||
    getId(session.listenerId) === String(reviewerId);
  if (!ok) throw httpError(403, "You do not have access to this session.");

  const review = await PeerReview.findOne({ sessionId, reviewerId })
    .populate("reviewerId", "anonymousAlias avatarId")
    .lean();
  return { review: review ? serializeReview(review, reviewerId) : null };
}

export async function getPeerPublicProfile({ targetUserId, viewerId }) {
  if (!mongoose.isValidObjectId(targetUserId)) {
    throw httpError(400, "Valid user ID is required.");
  }

  const user = await User.findById(targetUserId)
    .select(
      "anonymousAlias avatarId bio preferredLanguage ageBracket canSupportTopics openToGeneralListen listenerQuizPassedAt completedListenerChats isTrustedListener verifiedListeningMinutes liveMode isOnline lastSeenAt createdAt ratingAvg ratingCount"
    )
    .lean();

  if (!user) {
    throw httpError(404, "User profile not found.");
  }

  const targetOid = new mongoose.Types.ObjectId(String(targetUserId));
  const [reviewDocs, positiveUsers, sharedSession] = await Promise.all([
    PeerReview.find({ targetUserId: targetOid })
      .populate("reviewerId", "anonymousAlias avatarId")
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean(),
    getUniqueGoodListenerReviewCount(targetOid),
    String(viewerId) === String(targetUserId)
      ? Promise.resolve(null)
      : ChatSession.findOne({
          mode: "peer_match",
          listenerId: { $ne: null },
          status: { $ne: "cancelled" },
          $or: [
            { seekerId: viewerId, listenerId: targetOid },
            { seekerId: targetOid, listenerId: viewerId },
          ],
        })
          .sort({ updatedAt: -1 })
          .lean(),
  ]);

  const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const tagCounts = new Map();
  let sum = 0;

  for (const r of reviewDocs) {
    const s = Number(r.rating);
    if (s >= 1 && s <= 5) {
      breakdown[s] += 1;
      sum += s;
    }
    if (Array.isArray(r.tags)) {
      for (const t of r.tags) {
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }
    }
  }

  const totalReviews = reviewDocs.length;
  const ratingAvg = totalReviews > 0 ? Number((sum / totalReviews).toFixed(1)) : null;

  const topTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => ({
      id,
      label: REVIEW_TAG_LABELS[id] || id,
      count,
    }));

  const unlockedMilestones = CERTIFICATE_MILESTONES.filter((m) => positiveUsers >= m);
  const certificateMilestone =
    unlockedMilestones.length > 0
      ? unlockedMilestones[unlockedMilestones.length - 1]
      : 0;

  let myReview = null;
  let myRole = null;
  if (sharedSession) {
    myRole = getId(sharedSession.seekerId) === String(viewerId) ? "seeker" : "listener";
    const found = await PeerReview.findOne({
      sessionId: sharedSession._id,
      reviewerId: viewerId,
    })
      .populate("reviewerId", "anonymousAlias avatarId")
      .lean();
    myReview = found ? serializeReview(found, viewerId) : null;
  }

  return {
    profile: {
      id: user._id.toString(),
      alias: user.anonymousAlias || "Anonymous peer",
      avatarId: user.avatarId || "minimal_default",
      bio: user.bio || "",
      preferredLanguage: user.preferredLanguage || "hinglish",
      ageBracket: user.ageBracket || "18-22",
      canSupportTopics: Array.isArray(user.canSupportTopics) ? user.canSupportTopics : [],
      openToGeneralListen: Boolean(user.openToGeneralListen),
      quizPassed: Boolean(user.listenerQuizPassedAt),
      completedListenerChats: user.completedListenerChats || 0,
      verifiedListeningMinutes: user.verifiedListeningMinutes || 0,
      isTrustedListener: Boolean(user.isTrustedListener),
      liveMode: user.liveMode || "offline",
      isOnline: Boolean(user.isOnline),
      lastSeenAt: user.lastSeenAt || null,
      memberSince: user.createdAt || null,
      ratingAvg,
      ratingCount: totalReviews,
      certificateMilestone,
      positiveReviewUsers: positiveUsers,
      tier:
        certificateMilestone > 0
          ? `${certificateMilestone}+ Users Helped`
          : user.listenerQuizPassedAt
            ? "Verified Listener"
            : "Community Member",
    },
    ratingBreakdown: breakdown,
    topTags,
    reviews: reviewDocs.map((r) => serializeReview(r, viewerId)),
    relationship: {
      isSelf: String(viewerId) === String(targetUserId),
      hasChatted: Boolean(sharedSession),
      latestSessionId: sharedSession ? sharedSession._id.toString() : null,
      latestSessionStatus: sharedSession ? sharedSession.status : null,
      canSend: sharedSession ? isResumablePeerSession(sharedSession) : false,
      myRole,
      myReview,
    },
  };
}
