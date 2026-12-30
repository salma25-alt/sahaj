import * as lifecycleService from "../services/sessionLifecycleService.js";
import * as authService from "../services/authService.js";
import * as profileService from "../services/profileService.js";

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
  } catch (err) {
    next(err);
  }
}

export async function patchProfile(req, res, next) {
  try {
    const result = await profileService.updateProfile(req.userId, req.body || {});
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function postEmailChangeRequest(req, res, next) {
  try {
    const result = await profileService.requestEmailChangeOtp(
      req.userId,
      req.body?.newEmail
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function postEmailChangeVerify(req, res, next) {
  try {
    const result = await profileService.verifyEmailChangeOtp(req.userId, {
      rawEmail: req.body?.newEmail,
      otp: req.body?.otp,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
