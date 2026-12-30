import { useEffect, useState } from "react";
import { apiRequest } from "../services/api.js";

export default function MetricsPage() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/sessions/metrics", { token: "" })
      .then((data) => setStats(data))
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!stats) return <div className="center-state">Loading live impact metrics...</div>;

  const sources = Object.entries(stats.safetyEventsBySource || {});

  return (
    <div className="home-grid">
      <div className="card">
        <h1 style={{ marginTop: 0, color: "var(--primary)", fontSize: "1.45rem" }}>
          Live Impact & Privacy Proof
        </h1>
        <p className="muted" style={{ marginTop: 0 }}>
          Real-time aggregate metrics across anonymous sessions. Zero personal identifiers exposed.
        </p>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-value">{stats.rawMessagesInDb}</div>
            <div className="stat-label">Raw Messages in DB (Wiped on Close)</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.avgStressDelta}</div>
            <div className="stat-label">Avg Stress Drop (out of 5)</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.endedSessions} / {stats.totalSessions}</div>
            <div className="stat-label">Ended / Total Sessions</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.totalVerifiedListeningMinutes}m</div>
            <div className="stat-label">Verified Listening Minutes</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.quizPassedListeners}</div>
            <div className="stat-label">Quiz-Passed Listeners</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.listenerReturnRatePercent}%</div>
            <div className="stat-label">Listener Return Rate</div>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0, color: "var(--primary)" }}>Safety Guardrails Triggered</h3>
        {sources.length === 0 ? (
          <p className="muted" style={{ marginBottom: 0 }}>No safety events recorded yet.</p>
        ) : (
          <div className="source-list">
            {sources.map(([source, count]) => (
              <div key={source} className="source-row">
                <span>{source}</span>
                <strong>{count}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
