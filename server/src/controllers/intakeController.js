import * as aiIntakeService from "../services/aiIntakeService.js";

export async function analyze(req, res, next) {
  try {
    const { text, stressBefore } = req.body || {};
    const result = await aiIntakeService.analyzeIntake({
      userId: req.userId,
      text,
      stressBefore,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function confirmAmber(req, res, next) {
  try {
    const { intakeId, isInDistress } = req.body || {};
    const result = await aiIntakeService.confirmAmberIntake({
      userId: req.userId,
      intakeId,
      isInDistress,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
