const STEPS = [
  { id: 1, title: "Check-In", note: "Zero raw saved" },
  { id: 2, title: "Safety Gate", note: "Regex + Gemini" },
  { id: 3, title: "Smart Match", note: "Tier 1–3 or AI" },
  { id: 4, title: "Consent Card", note: "You pick info" },
  { id: 5, title: "Auto-Wipe", note: "0 DB messages" },
];

export default function JourneyStrip({ activeStep = 1 }) {
  return (
    <div className="journey-strip" aria-label="How Sahaj works">
      {STEPS.map((step, idx) => {
        const state =
          step.id < activeStep ? "done" : step.id === activeStep ? "active" : "";
        return (
          <div key={step.id} className={`journey-step ${state}`}>
            <span className="journey-num">{step.id < activeStep ? "✓" : step.id}</span>
            <div>
              <strong>{step.title}</strong>
              <small>{step.note}</small>
            </div>
            {idx < STEPS.length - 1 && <span className="journey-dash" aria-hidden="true" />}
          </div>
        );
      })}
    </div>
  );
}
