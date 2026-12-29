import * as aiWarmupService from "../services/aiWarmupService.js";
import { getPeakHoursStatus } from "../services/peakHoursService.js";
import * as matchService from "../services/matchService.js";

export function peakHours(req, res) {
  res.status(200).json(getPeakHoursStatus());
}

export async function requestMatch(req, res, next) {
  try {
    const { intakeId } = req.body || {};
    const result = await matchService.requestMatch({
      seekerId: req.userId,
      intakeId,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function contextCard(req, res, next) {
  try {
    const { action, editedSummary, editedIntent } = req.body || {};
    const result = await matchService.decideContextCard({
      userId: req.userId,
      sessionId: req.params.sessionId,
      action,
      editedSummary,
      editedIntent,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function currentSession(req, res, next) {
  try {
    const result = await matchService.getCurrentSession(req.userId);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const result = await matchService.getSessionById({
      userId: req.userId,
      sessionId: req.params.sessionId,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function warmupMessage(req, res, next) {
  try {
    const { text, history } = req.body || {};
    const result = await aiWarmupService.sendWarmupMessage({
      userId: req.userId,
      sessionId: req.params.sessionId,
      text,
      history,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function cancel(req, res, next) {
  try {
    const result = await matchService.cancelSession({
      userId: req.userId,
      sessionId: req.params.sessionId,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
