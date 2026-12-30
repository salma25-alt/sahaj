import * as reviewService from "../services/reviewService.js";

export async function getMyReview(req, res, next) {
  try {
    const data = await reviewService.getMySessionReview({
      sessionId: req.params.sessionId,
      reviewerId: req.userId,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function upsertReview(req, res, next) {
  try {
    const data = await reviewService.upsertSessionReview({
      sessionId: req.params.sessionId,
      reviewerId: req.userId,
      rating: req.body?.rating,
      comment: req.body?.comment,
      tags: req.body?.tags,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
}
