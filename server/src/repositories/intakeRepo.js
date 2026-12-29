import { IntakeCheck } from "../models/IntakeCheck.js";

export function createIntakeCheck(data) {
  return IntakeCheck.create(data);
}

export function resolveAmberCheckAtomic({
  intakeId,
  userId,
  nextTier,
  nextStatus,
  reasonCode,
}) {
  return IntakeCheck.findOneAndUpdate(
    {
      _id: intakeId,
      userId,
      safetyTier: "amber",
      status: "awaiting_confirmation",
    },
    {
      $set: {
        safetyTier: nextTier,
        status: nextStatus,
        reasonCode,
      },
    },
    { returnDocument: "after" }
  );
}
