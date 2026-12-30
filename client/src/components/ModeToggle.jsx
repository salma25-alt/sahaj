import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { apiRequest } from "../services/api.js";

export default function ModeToggle({ compact = false }) {
  const { user, refreshMe } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsQuiz, setNeedsQuiz] = useState(false);

  if (!user) return null;

  const isListening = user.liveMode === "ready_to_listen";
  const isOffline = user.liveMode === "offline";

  async function setMode(nextMode) {
    setBusy(true);
    setError("");
    setNeedsQuiz(false);
    try {
      await apiRequest("/users/live-mode", {
        method: "PATCH",
        body: { liveMode: nextMode },
      });
      await refreshMe();
    } catch (err) {
      if (err.status === 403 && nextMode === "ready_to_listen") {
        setNeedsQuiz(true);
      }
      setError(err.message || "Could not update mode right now.");
    } finally {
      setBusy(false);
    }
  }

  function handleSwitch() {
    setMode(isListening ? "need_support" : "ready_to_listen");
  }

  return (
    <div className={`mode-toggle-card ${compact ? "compact" : ""}`}>
      <div className="mode-toggle-row">
        <div>
          <div className="mode-title-line">
            <span
              className={`mode-dot-inline ${
                isListening ? "listen" : isOffline ? "offline" : "support"
              }`}
            />
            <strong>
              {isListening ? "Ready to Listen" : "Need Support"}
            </strong>
            {isOffline && <span className="mode-chip">Offline</span>}
          </div>
          <small className="muted">
            {isListening
              ? "Toggle ON — peers can match with you to share & vent."
              : isOffline
                ? "Currently paused. Toggle ON to listen, or click Need Support below."
                : "Toggle OFF — set as Need Support (looking to talk/vent)."}
          </small>
        </div>

        <button
          type="button"
          className={`switch-btn ${isListening ? "on" : ""}`}
          disabled={busy}
          onClick={handleSwitch}
          aria-label={isListening ? "Switch to Need Support" : "Switch to Ready to Listen"}
          title={isListening ? "Switch to Need Support" : "Switch to Ready to Listen"}
        >
          <span className="switch-knob" />
        </button>
      </div>

      <div className="mode-quick-actions">
        {isOffline && (
          <button
            type="button"
            className="btn btn-soft btn-sm"
            disabled={busy}
            onClick={() => setMode("need_support")}
          >
            Set Need Support
          </button>
        )}
        {!isOffline && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={busy}
            onClick={() => setMode("offline")}
          >
            Pause (Go Offline)
          </button>
        )}
      </div>

      {error && (
        <div className="alert alert-amber" style={{ marginTop: 10, marginBottom: 0 }}>
          {error}{" "}
          {needsQuiz && (
            <Link to="/listener" style={{ fontWeight: 700, color: "inherit" }}>
              Open Listener Quiz →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
