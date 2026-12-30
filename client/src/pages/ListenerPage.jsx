import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { apiRequest } from "../services/api.js";
import { downloadBadgeSvg } from "../utils/badgeSvg.js";

export default function ListenerPage() {
  const { user, refreshMe } = useAuth();
  const navigate = useNavigate();

  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [quizFeedback, setQuizFeedback] = useState("");
  const [badge, setBadge] = useState(null);
  const [waitingSession, setWaitingSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadBadge = useCallback(async () => {
    try {
      const data = await apiRequest("/users/listener-badge");
      setBadge(data);
    } catch {
      // Ignore badge load error
    }
  }, []);

  useEffect(() => {
    void loadBadge();
    if (!user?.listenerQuizPassedAt) {
      apiRequest("/users/listener-quiz")
        .then((data) => setQuiz(data))
        .catch((err) => setError(err.message));
    }
  }, [user?.listenerQuizPassedAt, loadBadge]);

  useEffect(() => {
    if (user?.liveMode !== "ready_to_listen") {
      setWaitingSession(null);
      return;
    }

    const poll = () => {
      apiRequest("/sessions/current")
        .then(({ session }) => {
          if (!session) {
            setWaitingSession(null);
            return;
          }
          if (session.status === "active") {
            navigate(`/chat/${session.id}`);
          } else if (session.status === "awaiting_card_consent") {
            setWaitingSession(session);
          }
        })
        .catch(() => {});
    };

    poll();
    const timer = setInterval(poll, 2500);
    return () => clearInterval(timer);
  }, [user?.liveMode, navigate]);

  async function submitQuiz(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setQuizFeedback("");
    try {
      const res = await apiRequest("/users/listener-quiz/submit", {
        method: "POST",
        body: { answers },
      });
      if (res.passed) {
        setQuizFeedback(`Passed ${res.score}/${res.total}! You can now go live as a listener.`);
        await refreshMe();
        await loadBadge();
      } else {
        setQuizFeedback(`Scored ${res.score}/${res.total}. All 3 answers are needed — give it another gentle try.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleLiveMode(nextMode) {
    setBusy(true);
    setError("");
    try {
      await apiRequest("/users/live-mode", {
        method: "PATCH",
        body: { liveMode: nextMode },
      });
      await refreshMe();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const isLive = user?.liveMode === "ready_to_listen";
  const onCooldown = user?.cooldownUntil && new Date(user.cooldownUntil) > new Date();

  return (
    <div className="home-grid">
      <div className="card">
        <h1 style={{ marginTop: 0, color: "var(--primary)", fontSize: "1.45rem" }}>
          Listener Hub
        </h1>
        <p className="muted" style={{ marginTop: 0 }}>
          Hold calm, non-judgmental space for fellow students — no diagnosing, no unsolicited advice.
        </p>

        {error && <div className="alert alert-error">{error}</div>}
        {quizFeedback && (
          <div className={`alert ${user?.listenerQuizPassedAt ? "alert-success" : "alert-amber"}`}>
            {quizFeedback}
          </div>
        )}

        {onCooldown && (
          <div className="alert alert-amber">
            Your listener mode is on cooldown until {new Date(user.cooldownUntil).toLocaleString("en-IN")}. You can still seek support.
          </div>
        )}

        {user?.listenerQuizPassedAt ? (
          <div className="form-grid">
            <div className="context-card-box" style={{ margin: 0 }}>
              <strong>Live Status: </strong>
              {isLive ? "Ready to Listen (matching automatically...)" : "Offline"}
              {waitingSession && (
                <p className="muted" style={{ marginBottom: 0 }}>
                  Matched with <strong>{waitingSession.partnerAlias}</strong> — waiting for them to approve their 2-line context card before chat opens.
                </p>
              )}
            </div>

            <div className="action-row" style={{ marginTop: 0 }}>
              {!isLive ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || onCooldown}
                  onClick={() => toggleLiveMode("ready_to_listen")}
                >
                  Go Live: Ready to Listen
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={busy}
                  onClick={() => toggleLiveMode("offline")}
                >
                  Go Offline
                </button>
              )}
            </div>
          </div>
        ) : (
          quiz && (
            <form className="form-grid" onSubmit={submitQuiz}>
              <p style={{ margin: 0, fontWeight: 600, color: "var(--primary)" }}>
                Pass this 3-scenario Hinglish Listener Quiz ({quiz.passScore}/{quiz.questions.length} required)
              </p>
              {quiz.questions.map((q, idx) => (
                <div key={q.id} className="quiz-item">
                  <h4>Q{idx + 1}. {q.scenario}</h4>
                  <div className="quiz-options">
                    {q.options.map((opt) => (
                      <label
                        key={opt.id}
                        className={`quiz-option ${answers[q.id] === opt.id ? "selected" : ""}`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={answers[q.id] === opt.id}
                          onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.id }))}
                        />
                        <span>{opt.text}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy || Object.keys(answers).length < quiz.questions.length}
              >
                {busy ? "Checking..." : "Submit Quiz"}
              </button>
            </form>
          )
        )}
      </div>

      {badge && (
        <div className="badge-card">
          <h2 style={{ marginTop: 0, color: "var(--primary)", fontSize: "1.2rem" }}>
            {badge.tier} — {badge.anonymousAlias}
          </h2>
          <div className="badge-stats">
            <div>
              <div className="stat-value">{badge.verifiedListeningMinutes}</div>
              <div className="stat-label">Verified Minutes</div>
            </div>
            <div>
              <div className="stat-value">{badge.completedListenerChats}</div>
              <div className="stat-label">Completed Chats</div>
            </div>
          </div>
          <p className="muted" style={{ fontSize: "0.82rem" }}>{badge.disclaimer}</p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!badge.quizPassed}
            onClick={() => downloadBadgeSvg(badge)}
          >
            Download Badge (SVG)
          </button>
        </div>
      )}
    </div>
  );
}
