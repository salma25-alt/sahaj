import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { apiRequest } from "../services/api.js";
import { downloadBadgeSvg, getBadgeProgress } from "../utils/badgeSvg.js";
import "../styles/listener.css";

const ACADEMY_TIPS = [
  { title: "Reflect back", body: "Repeat the feeling gently: 'Sun kar lag raha hai kaafi pressure aa gaya hai.'" },
  { title: "Validate first", body: "Jab tak advice na maange, solution mat do — bas presence rakho." },
  { title: "Stay curious", body: "Chhote open questions poochho: 'Sabse zyada kis baat ne thaka diya?'" },
  { title: "Keep boundaries", body: "Instagram/phone kabhi mat do. Serious crisis ho toh helpline 14416." },
];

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
      // Ignore transient error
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
    if (user?.liveMode !== "ready_to_listen") { setWaitingSession(null); return undefined; }
    const poll = () => {
      apiRequest("/sessions/current")
        .then(({ session }) => {
          if (!session) { setWaitingSession(null); return; }
          if (session.status === "active") navigate(`/chat/${session.id}`);
          else if (session.status === "awaiting_card_consent") setWaitingSession(session);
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
        setQuizFeedback(`Great job (${res.score}/${res.total})! Ab aap Go Live switch ON kar sakte hain. 10 unique good reviews (4★–5★) milne par certificate unlock hoga.`);
        await refreshMe();
        await loadBadge();
      } else {
        setQuizFeedback(`Scored ${res.score}/${res.total}. All 3 answers need to be correct — ek baar aur try karein.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleLiveMode() {
    setBusy(true);
    setError("");
    const nextMode = user?.liveMode === "ready_to_listen" ? "need_support" : "ready_to_listen";
    try {
      await apiRequest("/users/live-mode", { method: "PATCH", body: { liveMode: nextMode } });
      await refreshMe();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const isLive = user?.liveMode === "ready_to_listen";
  const onCooldown = user?.cooldownUntil && new Date(user.cooldownUntil) > new Date();
  const progress = getBadgeProgress(badge);
  const initial = (user?.anonymousAlias || "L").charAt(0).toUpperCase();

  const totalQuestions = quiz?.questions?.length || 0;
  const answeredCount = quiz ? quiz.questions.filter((q) => Boolean(answers[q.id])).length : 0;
  const quizPct = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const allAnswered = totalQuestions > 0 && answeredCount >= totalQuestions;

  return (
    <div className="lh-page">
      <div className="lh-main">
        <section className="lh-card">
          <div className="lh-head">
            <span className="lh-avatar" aria-hidden="true">{initial}</span>
            <div>
              <h1>Listener Hub</h1>
              <p>
                {user?.listenerQuizPassedAt
                  ? "Switch online whenever you have 15–20 calm minutes to listen."
                  : "Complete the quick 3-scenario empathy check to start listening."}
              </p>
            </div>
          </div>

          {error && <div className="lh-alert lh-alert-error" role="alert">{error}</div>}
          {quizFeedback && (
            <div className={`lh-alert ${user?.listenerQuizPassedAt ? "lh-alert-success" : "lh-alert-amber"}`} role="status">
              {quizFeedback}
            </div>
          )}
          {onCooldown && (
            <div className="lh-alert lh-alert-amber">
              Listener mode is resting until {new Date(user.cooldownUntil).toLocaleString("en-IN")}.
            </div>
          )}

          {user?.listenerQuizPassedAt ? (
            <div className="lh-toggle-row">
              <div>
                <strong>{isLive ? "Ready to Listen & Available" : "Need Support"}</strong>
                <span>
                  {waitingSession
                    ? `Matched with ${waitingSession.partnerAlias} — waiting for them to confirm their card.`
                    : isLive
                      ? "Listening queue active — chat opens automatically once matched."
                      : "OFF: Need Support · ON: Ready to Listen."}
                </span>
              </div>
              <button
                type="button"
                aria-label="Toggle Listener Availability"
                disabled={busy || onCooldown}
                className={`lh-switch ${isLive ? "on" : ""}`}
                onClick={toggleLiveMode}
              >
                <span className="lh-switch-knob" />
              </button>
            </div>
          ) : (
            quiz && (
              <form className="lh-quiz-form" onSubmit={submitQuiz}>
                <div>
                  <div className="lh-quiz-meta">
                    <span>Click any answer card below</span>
                    <span className={`lh-quiz-pill ${allAnswered ? "ready" : ""}`}>
                      {answeredCount}/{totalQuestions} answered
                    </span>
                  </div>
                  <div className="lh-progress-track" aria-hidden="true">
                    <div className="lh-progress-fill" style={{ width: `${quizPct}%` }} />
                  </div>
                </div>

                {quiz.questions.map((q, idx) => (
                  <div key={q.id} className="lh-q-card">
                    <div className="lh-q-head">
                      <span className="lh-q-tag">Q{idx + 1}</span>
                      <h4 id={`lh-q-${q.id}`} className="lh-q-title">{q.scenario}</h4>
                    </div>
                    <div className="lh-options" role="radiogroup" aria-labelledby={`lh-q-${q.id}`}>
                      {q.options.map((opt) => {
                        const isSelected = answers[q.id] === opt.id;
                        return (
                          <label key={opt.id} className={`lh-opt ${isSelected ? "selected" : ""}`}>
                            <input
                              className="lh-radio-input"
                              type="radio"
                              name={q.id}
                              value={opt.id}
                              checked={isSelected}
                              onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.id }))}
                            />
                            <span className="lh-opt-text">{opt.text}</span>
                            <span className="lh-opt-check" aria-hidden="true">
                              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <button
                  type="submit"
                  className="lh-submit"
                  disabled={busy || !allAnswered}
                >
                  {busy
                    ? "Checking..."
                    : allAnswered
                      ? "Submit Empathy Quiz"
                      : `Select all ${totalQuestions} answers (${answeredCount}/${totalQuestions})`}
                </button>
              </form>
            )
          )}
        </section>

        <section className="lh-card">
          <span className="lh-tag">Listener Academy</span>
          <h2 className="lh-academy-title">Active listening essentials</h2>
          <div className="lh-academy-grid">
            {ACADEMY_TIPS.map((tip) => (
              <div key={tip.title} className="lh-academy-item">
                <strong>{tip.title}</strong>
                <span>{tip.body}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <aside className="lh-card lh-side">
        <span className="lh-tag">Verified Recognition</span>
        <h2>{progress.earned ? progress.tierName : "No badge earned yet"}</h2>
        <p className="lh-side-sub">
          {progress.positiveUsers}/10 good reviews ({progress.minStars}★+) · {progress.chats} chats
        </p>

        <div className="lh-progress-track">
          <div className="lh-progress-fill" style={{ width: `${progress.pct}%` }} />
        </div>
        <p className="lh-side-next">{progress.nextLabel}</p>

        <div className="lh-tier-list">
          {progress.tiers.map((t) => (
            <div key={t.id} className={`lh-tier-row ${t.unlocked ? "unlocked" : ""}`}>
              <div>
                <strong>{t.title}</strong>
                <small>{t.req}</small>
              </div>
              <span className="lh-tier-pill">{t.unlocked ? "Unlocked" : "Locked"}</span>
            </div>
          ))}
        </div>

        {progress.earned ? (
          <>
            <p className="lh-disclaimer">{badge?.disclaimer}</p>
            <button type="button" className="lh-submit" onClick={() => downloadBadgeSvg(badge)}>
              Download Badge (SVG)
            </button>
          </>
        ) : (
          <div className="lh-alert lh-alert-amber">
            Passing the quiz unlocks <strong>Go Live</strong> only. Certificates unlock after <strong>10 unique good reviews (4★–5★)</strong>, then 20+ and 50+.
          </div>
        )}
      </aside>
    </div>
  );
}
