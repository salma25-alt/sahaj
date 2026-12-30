import { useState } from "react";
import { Link } from "react-router-dom";
import { inspectDemoText } from "../utils/safetySandbox.js";
import "../styles/how.css";

const STEPS = [
  {
    id: 1,
    tag: "01",
    title: "Private OTP",
    body: "College email sirf verify karne ke liye use hota hai aur kisi bhi user ya profile par kabhi nahi dikhta.",
  },
  {
    id: 2,
    tag: "02",
    title: "Safety Shield",
    body: "Phone numbers (digits ya Hinglish words), @handles, links aur intense distress signals message bhejne se pehle hi auto-check hote hain — phir sahi support topic select hota hai.",
  },
  {
    id: 3,
    tag: "03",
    title: "Warm Match",
    body: "Heavy stress chats experienced listeners ko jaati hain. Agar koi live listener na ho, toh turant AI Warm-Up Companion ready rehta hai.",
  },
  {
    id: 4,
    tag: "04",
    title: "Consent Card",
    body: "Chat khulne se pehle aap dekhte hain ki listener ko kaunsi 2 lines dikhengi — chahein toh Edit karein ya 'Start Fresh' dabayein.",
  },
  {
    id: 5,
    tag: "05",
    title: "Saved Inbox",
    body: "Active aur purani conversations aapke private Chats section mein safely organized rehti hain — sirf aapko aur aapke peer ko dikhti hain.",
  },
];

const PRESETS = [
  "Aaj hostel mein thoda akela lag raha hai",
  "Exam ne maar daala, 2 backlog aa gaye",
  "mera number nau aath saath chhe paanch",
  "mera @rahul_99 insta pe aao",
  "Main 16 saal ka hoon",
];

export default function HowItWorksPage() {
  const [selected, setSelected] = useState(1);
  const [sample, setSample] = useState("mera number nau aath saath chhe paanch");
  const active = STEPS.find((s) => s.id === selected) || STEPS[0];
  const verdict = inspectDemoText(sample);
  const statusClass = verdict.status || "empty";

  return (
    <div className="hw-page">
      <section className="hw-hero">
        <div>
          <span className="hw-tag">How Sahaj Works</span>
          <h1>Simple, warm, and built for anonymity</h1>
          <p>Tap any step below to see what happens behind the scenes.</p>
        </div>
        <Link to="/metrics" className="hw-cta">
          See Community Pulse
        </Link>
      </section>

      <div className="hw-steps" role="tablist" aria-label="How Sahaj works steps">
        {STEPS.map((step) => {
          const isActive = selected === step.id;
          return (
            <button
              key={step.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`hw-step-btn ${isActive ? "active" : ""}`}
              onClick={() => setSelected(step.id)}
            >
              <span>Step {step.tag}</span>
              <strong>{step.title}</strong>
            </button>
          );
        })}
      </div>

      <section className="hw-card" role="tabpanel">
        <span className="hw-tag">Step {active.tag}</span>
        <h2>{active.title}</h2>
        <p className="hw-card-body">{active.body}</p>
      </section>

      <section className="hw-card">
        <span className="hw-tag">Try It Live</span>
        <h2>Test the Safety Shield</h2>
        <p className="hw-sub">
          Runs locally in your browser — nothing is stored or sent.
        </p>

        <div className="hw-chips">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={sample === p}
              className={`hw-chip ${sample === p ? "active" : ""}`}
              onClick={() => setSample(p)}
            >
              {p}
            </button>
          ))}
        </div>

        <input
          className="hw-input"
          value={sample}
          onChange={(e) => setSample(e.target.value)}
          placeholder="Type any Hinglish/English message to test..."
        />

        <div className={`hw-result ${statusClass}`} role="status">
          <div className="hw-result-head">
            <span className="hw-result-dot" aria-hidden="true" />
            <strong>{verdict.title}</strong>
          </div>
          {verdict.detail && <p>{verdict.detail}</p>}
        </div>
      </section>
    </div>
  );
}
