export const SAFE_TOPICS = [
  { id: "exam_placement", label: "Exam & Placement Stress" },
  { id: "hostel_loneliness", label: "Hostel & Loneliness" },
  { id: "family_expectations", label: "Family Expectations" },
  { id: "friendship_conflict", label: "Friendship Conflict" },
  { id: "work_burnout", label: "Study / Work Burnout" },
  { id: "procrastination", label: "Overthinking & Procrastination" },
  { id: "self_confidence", label: "Self-Confidence" },
  { id: "general_vent", label: "Just Need to Vent" },
];

export const TOPIC_LABEL_MAP = Object.fromEntries(
  SAFE_TOPICS.map((t) => [t.id, t.label])
);

export const AGE_BRACKETS = ["18-22", "23-28", "29+"];

export const LANGUAGES = [
  { id: "hinglish", label: "Hinglish" },
  { id: "hindi", label: "Hindi" },
  { id: "english", label: "English" },
];

export const INTENTS = [
  { id: "vent", label: "Sirf vent karna hai" },
  { id: "relate", label: "Koi samjhe / relate kare" },
  { id: "advice", label: "Thodi practical advice" },
];

export const REPORT_REASONS = [
  { id: "unsolicited_advice", label: "Unsolicited advice / lecturing" },
  { id: "judgmental", label: "Judgmental tone" },
  { id: "boundary_violation", label: "Asked for personal info / socials" },
  { id: "harassment", label: "Disrespectful or harassing message" },
  { id: "other", label: "Something else felt uncomfortable" },
];

export const HELPLINE_DEFAULTS = [
  { name: "Tele-MANAS (24x7 Support)", number: "14416" },
  { name: "National Emergency", number: "112" },
];
