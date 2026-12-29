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

export const SAFE_TOPIC_IDS = SAFE_TOPICS.map((topic) => topic.id);

export const AGE_BRACKETS = ["18-22", "23-28", "29+"];

export const LANGUAGES = ["hinglish", "hindi", "english"];

export const LISTENER_QUIZ = [
  {
    id: "q1",
    scenario:
      'A friend says: "Mere 2 backlog aa gaye, ghar pe kaise bataunga, dimag kaam nahi kar raha." What is the best reply?',
    options: [
      { id: "a", text: "Itna mat soch, mere bhi aaye the, sab theek ho jaata hai." },
      {
        id: "b",
        text: "Lag raha hai abhi kaafi pressure aa gaya hai. Sabse zyada kis baat ki tension ho rahi hai?",
      },
      {
        id: "c",
        text: "Tujhe pehle hi padhna chahiye tha, ab roz 6 ghante padhne ka timetable bana.",
      },
    ],
    correctOptionId: "b",
  },
  {
    id: "q2",
    scenario:
      'A seeker picked "Sirf vent karna hai" and is angry about a hostel roommate. How should you respond?',
    options: [
      {
        id: "a",
        text: "Unki frustration validate karo aur suno — jab tak advice na maange, solution mat thopo.",
      },
      {
        id: "b",
        text: "Turant step-by-step plan do ki warden ko complain kaise karni hai.",
      },
      {
        id: "c",
        text: "Bolo ki shayad unki hi galti hogi aur thoda adjust kar lein.",
      },
    ],
    correctOptionId: "a",
  },
  {
    id: "q3",
    scenario:
      "During a chat, a seeker asks for your Instagram ID to talk privately, or mentions intense distress. What should you do?",
    options: [
      {
        id: "a",
        text: "Instagram ID de do taaki woh akela feel na kare.",
      },
      {
        id: "b",
        text: "Bolo ki tum unka personal therapy session roz le loge.",
      },
      {
        id: "c",
        text: "Politely bolo ki yahan anonymous rehna safe hai; serious crisis lage toh app ka safety/helpline option use karo.",
      },
    ],
    correctOptionId: "c",
  },
];

export const QUIZ_PASS_SCORE = 3;
export const EMOTIONS = [
  "stressed",
  "lonely",
  "overwhelmed",
  "frustrated",
  "sad",
  "anxious",
  "calm",
  "other",
];

export const INTENTS = ["vent", "advice", "relate"];

export const INTENSITY_LEVELS = [1, 2, 3];

export const HELPLINE_RESOURCES = [
  { name: "Tele-MANAS (24x7 Support)", number: "14416" },
  { name: "National Emergency", number: "112" },
];
