import { useEffect, useState } from "react";

const PHASES = [
  { label: "Inhale", secs: 4, mode: "inhale" },
  { label: "Hold", secs: 4, mode: "hold" },
  { label: "Exhale", secs: 6, mode: "exhale" },
];

const CYCLE_SECONDS = PHASES.reduce((sum, p) => sum + p.secs, 0);

function getPhaseState(totalTicks) {
  const inCycle = totalTicks % CYCLE_SECONDS;
  let acc = 0;
  for (let i = 0; i < PHASES.length; i += 1) {
    const p = PHASES[i];
    if (inCycle < acc + p.secs) {
      return { phase: p, left: acc + p.secs - inCycle };
    }
    acc += p.secs;
  }
  return { phase: PHASES[0], left: PHASES[0].secs };
}

export default function BreathingPebble({ onCycleComplete }) {
  const [running, setRunning] = useState(false);
  const [ticks, setTicks] = useState(0);

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => {
      setTicks((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (running && ticks > 0 && ticks % CYCLE_SECONDS === 0) {
      onCycleComplete?.();
    }
  }, [running, ticks, onCycleComplete]);

  const { phase, left } = getPhaseState(ticks);
  const completedCycles = Math.floor(ticks / CYCLE_SECONDS);

  function toggle() {
    if (running) {
      setRunning(false);
      setTicks(0);
    } else {
      setTicks(0);
      setRunning(true);
    }
  }

  return (
    <div className="calm-widget">
      <div className="calm-widget-head">
        <div>
          <strong>4-4-6 Breathing</strong>
          {completedCycles > 0 && (
            <small className="muted" style={{ display: "block", fontSize: "0.72rem" }}>
              {completedCycles} cycle{completedCycles > 1 ? "s" : ""} done
            </small>
          )}
        </div>
        <button type="button" className="btn btn-soft btn-sm" onClick={toggle}>
          {running ? "Stop" : "Start"}
        </button>
      </div>
      <div className="breath-stage">
        <div className={`breath-halo ${running ? phase.mode : ""}`} />
        <div className={`breath-core ${running ? phase.mode : ""}`}>
          <strong>{running ? left : "Pause"}</strong>
          <span>{running ? phase.label : "Tap Start"}</span>
        </div>
      </div>
    </div>
  );
}
