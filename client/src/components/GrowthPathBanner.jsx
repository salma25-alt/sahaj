import { useState } from "react";
import { Link } from "react-router-dom";
import BreathingPebble from "./BreathingPebble.jsx";
import { GROWTH_STEP_IDS } from "../utils/growthTracker.js";

export default function GrowthPathBanner({
  done = {},
  streak = 0,
  onToggleBreath,
  onJumpMood,
  onJumpWrite,
  onJumpChat,
}) {
  const [showBreath, setShowBreath] = useState(false);

  const doneCount = GROWTH_STEP_IDS.filter((id) => Boolean(done[id])).length;
  const total = GROWTH_STEP_IDS.length;
  const allDone = doneCount === total;

  const steps = [
    {
      id: "mood",
      num: 1,
      title: "Mood",
      sub: done.mood ? "Checked in" : "Pick how you feel",
      auto: true,
      onAction: onJumpMood,
    },
    {
      id: "breath",
      num: 2,
      title: "Deep Breaths",
      sub: done.breath ? "Completed" : "Tap circle to tick",
      auto: false,
    },
    {
      id: "share",
      num: 3,
      title: "Express",
      sub: done.share ? "Thought written" : "Write 1–2 lines",
      auto: true,
      onAction: onJumpWrite,
    },
    {
      id: "chat",
      num: 4,
      title: "Connect",
      sub: done.chat ? "Session started" : "Listener or AI",
      auto: true,
      onAction: onJumpChat,
    },
    {
      id: "listen",
      num: 5,
      title: "Listener Hub",
      sub: done.listen ? "Explored" : "Visit anytime",
      auto: true,
      linkTo: "/listener",
    },
  ];

  return (
    <section className="gp-banner" aria-label="Your Daily Growth Path">
      <div className="gp-head">
        <div>
          <div className="gp-title-row">
            <h2>Your Daily Growth Path</h2>
            {streak > 0 && <span className="gp-streak-pill">{streak}d streak</span>}
          </div>
          <p className="gp-subtitle">
            Most steps track automatically — tick Deep Breaths yourself when done.
          </p>
        </div>

        <div className="gp-count-pill" aria-label={`${doneCount} of ${total} steps completed`}>
          <strong>{doneCount}</strong>
          <span>/ {total} today</span>
        </div>
      </div>

      <ol className="gp-track">
        {steps.map((step) => {
          const isDone = Boolean(done[step.id]);
          const isManual = !step.auto;

          const nodeVisual = (
            <span
              className={`gp-node ${isDone ? "done" : ""} ${isManual && !isDone ? "manual" : ""}`}
              aria-hidden="true"
            >
              {isDone ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                step.num
              )}
            </span>
          );

          const copy = (
            <span className="gp-step-text">
              <strong className="gp-step-title">{step.title}</strong>
              <span className="gp-step-sub">{step.sub}</span>
            </span>
          );

          return (
            <li key={step.id} className={`gp-step ${isDone ? "done" : ""}`}>
              {isManual ? (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isDone}
                  className="gp-step-trigger"
                  onClick={() => onToggleBreath(!isDone)}
                >
                  {nodeVisual}
                  {copy}
                </button>
              ) : step.linkTo ? (
                <Link to={step.linkTo} className="gp-step-trigger">
                  {nodeVisual}
                  {copy}
                </Link>
              ) : (
                <button
                  type="button"
                  className="gp-step-trigger"
                  onClick={step.onAction}
                >
                  {nodeVisual}
                  {copy}
                </button>
              )}

              {isManual && (
                <button
                  type="button"
                  className={`gp-timer-link ${showBreath ? "active" : ""}`}
                  onClick={() => setShowBreath((prev) => !prev)}
                >
                  {showBreath ? "Hide timer" : "Try 4-4-6"}
                </button>
              )}
            </li>
          );
        })}
      </ol>

      {showBreath && (
        <div className="gp-breath-panel">
          <div className="gp-breath-info">
            <span className="hp-tag">Guided Pause</span>
            <h3>3 slow deep breaths lo</h3>
            <p>
              Inhale 4s, hold 4s, exhale 6s. Poora hone par upar{" "}
              <strong>Deep Breaths</strong> circle tap karke tick kar dena.
            </p>
            <button
              type="button"
              className="gp-close-breath"
              onClick={() => setShowBreath(false)}
            >
              Close timer
            </button>
          </div>
          <div className="gp-breath-widget">
            <BreathingPebble />
          </div>
        </div>
      )}

      {allDone && (
        <div className="gp-complete-bar">
          Aaj ke saare 5 steps complete — khud ke liye waqt nikalne ke liye shukriya.
        </div>
      )}
    </section>
  );
}
