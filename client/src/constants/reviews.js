export const REVIEW_TAGS = [
  { id: "good_listener", label: "Good listener" },
  { id: "calm_vibe", label: "Calm vibe" },
  { id: "empathetic", label: "Empathetic" },
  { id: "no_judgment", label: "No judgement" },
  { id: "helpful", label: "Helpful" },
  { id: "respectful", label: "Respectful" },
];

export const REVIEW_TAG_MAP = Object.fromEntries(
  REVIEW_TAGS.map((t) => [t.id, t.label])
);

export const STAR_LABELS = {
  1: "Needs care",
  2: "Okay",
  3: "Helpful",
  4: "Really good",
  5: "Amazing support",
};
