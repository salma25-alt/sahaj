import * as lifecycleService from "../services/sessionLifecycleService.js";
import * as authService from "../services/authService.js";

export function getListenerQuiz(req, res) {
  res.status(200).json(authService.getPublicListenerQuiz());
}

export async function postListenerQuiz(req, res, next) {
  try {
    const { answers } = req.body || {};
    const result = await authService.submitListenerQuiz(req.userId, answers);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
export async function patchLiveMode(req, res, next) {
  try {
    const { liveMode } = req.body || {};
    const result = await authService.updateLiveMode(req.userId, liveMode);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function listenerBadge(req, res, next) {
  try {
    res.status(200).json(await lifecycleService.getListenerBadge(req.userId));
  } catch (err) { next(err); }
}
