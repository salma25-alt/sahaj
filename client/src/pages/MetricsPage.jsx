import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../services/api.js";

const GUARD_LABELS = {
  fast_path: { title: "Instant Privacy Shield", desc: "Caught phone numbers, spoken Hinglish digits, links, or @handles before sending." },
  async_shadow: { title: "Background Safety Check", desc: "Silently reviewed chats for subtle coercion or boundary risks." },
  crisis_gate: { title: "Crisis & 18+ Support Gate", desc: "Routed urgent distress cues straight to Tele-MANAS (14416) / 112." },
  user_report: { title: "Member Boundary Report", desc: "Ended & wiped chats immediately when someone felt uncomfortable." },
};

export default function MetricsPage() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/sessions/metrics", { token: "" });
      setStats(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!stats) return <div className="center-state">Loading community pulse...</div>;

  const sources = Object.entries(stats.safetyEventsBySource || {});
  const maxGuard = Math.max(1, ...sources.map(([, c]) => Number(c)));
  const beforePct = Math.min(100, (Number(stats.avgStressBefore || 0) / 5) * 100);
  const afterPct = Math.min(100, (Number(stats.avgStressAfter || 0) / 5) * 100);

  return (
    <div className="stack">
      <section className="pulse-banner">
        <div>
          <span className="section-tag">Community Pulse</span>
          <h1>Calm, safe, and wiped clean</h1>
          <p className="muted" style={{ margin: 0 }}>
            Live anonymous totals — zero names, emails, or saved transcripts.
          </p>
          <div className="action-row" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={load} disabled={loading}>
              {loading ? "Refreshing..." : "Refresh"}
            </button>
            <Link to="/how" className="btn btn-outline btn-sm">How Privacy Works</Link>
          </div>
        </div>
        <div className="pulse-zero">
          <strong>{stats.rawMessagesInDb}</strong>
          <span>Chats Saved in DB</span>
        </div>
      </section>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value">{stats.feedbackCount > 0 ? `-${stats.avgStressDelta}` : "—"}</div>
          <div className="stat-label">Avg stress drop (1–5)</div>
          {stats.feedbackCount > 0 && (
            <div className="bar-pair">
              <div className="bar-track-row">
                <span>Before</span>
                <div className="bar-track"><div className="bar-fill before" style={{ width: `${beforePct}%` }} /></div>
                <strong>{stats.avgStressBefore}</strong>
              </div>
              <div className="bar-track-row">
                <span>After</span>
                <div className="bar-track"><div className="bar-fill after" style={{ width: `${afterPct}%` }} /></div>
                <strong>{stats.avgStressAfter}</strong>
              </div>
            </div>
          )}
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.endedSessions} / {stats.totalSessions}</div>
          <div className="stat-label">Completed &amp; wiped chats</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.totalVerifiedListeningMinutes}m</div>
          <div className="stat-label">Verified listening minutes</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.quizPassedListeners}</div>
          <div className="stat-label">Trained peer listeners</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.listenerReturnRatePercent}%</div>
          <div className="stat-label">Returning listeners</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{stats.feedbackCount}</div>
          <div className="stat-label">Post-chat reflections</div>
        </div>
      </div>

      <section className="card">
        <h2 style={{ margin: "0 0 4px", fontSize: "1.2rem" }}>Safety Checks in Action</h2>
        <p className="muted" style={{ margin: 0, fontSize: "0.84rem" }}>Real-time moderation counters keeping chats anonymous.</p>
        {sources.length === 0 ? (
          <p className="muted" style={{ marginTop: 12 }}>No safety triggers yet.</p>
        ) : (
          <div className="guard-list">
            {sources.map(([source, count]) => {
              const meta = GUARD_LABELS[source] || { title: source, desc: "Safety moderation event." };
              return (
                <div key={source} className="guard-item">
                  <div className="guard-head">
                    <strong>{meta.title}</strong>
                    <span className="guard-count">{count} handled</span>
                  </div>
                  <p className="muted" style={{ margin: "0 0 8px", fontSize: "0.8rem" }}>{meta.desc}</p>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${Math.round((Number(count) / maxGuard) * 100)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
