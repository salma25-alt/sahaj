import * as reviewService from "../services/reviewService.js";

export async function getPeerProfile(req, res, next) {
  try {
    const data = await reviewService.getPeerPublicProfile({
      targetUserId: req.params.userId,
      viewerId: req.userId,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
}
