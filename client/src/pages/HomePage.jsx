import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ContextCardPreview from "../components/ContextCardPreview.jsx";
import HelplineModal from "../components/HelplineModal.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { apiRequest } from "../services/api.js";

const STRESS_LABELS = ["Light", "Mild", "Medium", "Heavy", "Overload"];

export default function HomePage() {
  const { user, refreshMe } = useAuth();
  const navigate = useNavigate();

  const [text, setText] = useState("");
  const [stressBefore, setStressBefore] = useState(3);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const [pendingSession, setPendingSession] = useState(null);
  const [amberData, setAmberData] = useState(null);
  const [redData, setRedData] = useState(null);

  const checkCurrentSession = useCallback(async () => {
    try {
      const { session } = await apiRequest("/sessions/current");
      if (!session) {
        setPendingSession(null);
        return;
      }
      if (session.status === "active") {
        navigate(`/chat/${session.id}`);
        return;
      }
      if (session.status === "ai_warmup") {
        navigate(`/warmup/${session.id}`);
        return;
      }
      if (session.status === "awaiting_card_consent") {
        if (session.role === "seeker") {
          setPendingSession(session);
        } else {
          navigate("/listener");
        }
      }
    } catch {
      // Ignore transient check errors
    }
  }, [navigate]);

  useEffect(() => {
    void checkCurrentSession();
  }, [checkCurrentSession]);

  async function matchWithIntake(intakeId) {
    setInfo("Finding the calmest available peer listener...");
    const result = await apiRequest("/sessions/request-match", {
      method: "POST",
      body: { intakeId },
    });
    if (result.matched && result.session) {
      setPendingSession(result.session);
      setInfo("");
      return;
    }
    if (result.fallback === "ai_warmup" && result.session) {
      navigate(`/warmup/${result.session.id}`);
      return;
    }
    setInfo(result.message || "");
  }

  async function handleIntakeSubmit(e) {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const res = await apiRequest("/intake/analyze", {
        method: "POST",
        body: { text: text.trim(), stressBefore },
      });

      if (res.safetyTier === "red") {
        setRedData(res);
        return;
      }
      if (res.safetyTier === "amber") {
        setAmberData(res);
        return;
      }
      await matchWithIntake(res.intakeId);
      setText("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAmberChoice(isInDistress) {
    if (!amberData) return;
    setBusy(true);
    setError("");
    try {
      const res = await apiRequest("/intake/confirm-amber", {
        method: "POST",
        body: { intakeId: amberData.intakeId, isInDistress },
      });
      setAmberData(null);
      if (res.safetyTier === "red") {
        setRedData(res);
        return;
      }
      await matchWithIntake(res.intakeId);
      setText("");
    } catch (err) {
      setAmberData(null);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleContextDecision(payload) {
    if (!pendingSession) return;
    setBusy(true);
    setError("");
    try {
      const res = await apiRequest(`/sessions/${pendingSession.id}/context-card`, {
        method: "POST",
        body: payload,
      });
      if (res.escalated) {
        setPendingSession(null);
        setRedData(res);
        return;
      }
      if (res.session?.id) {
        navigate(`/chat/${res.session.id}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleNeedSupport() {
    setBusy(true);
    setError("");
    try {
      await apiRequest("/users/live-mode", {
        method: "PATCH",
        body: { liveMode: "need_support" },
      });
      await refreshMe();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="home-grid">
      <section className="welcome-banner">
        <div>
          <h1>Hi {user?.anonymousAlias}</h1>
          <p className="muted" style={{ margin: 0 }}>
            Share what is on your mind in Hinglish, Hindi, or English — no names, no numbers.
          </p>
        </div>
        <div className="action-row" style={{ marginTop: 0 }}>
          <Link to="/listener" className="btn btn-soft">
            {user?.listenerQuizPassedAt ? "Switch to Listener Mode" : "Become a Listener"}
          </Link>
        </div>
      </section>

      {error && <div className="alert alert-error">{error}</div>}
      {info && <div className="alert alert-success">{info}</div>}

      {pendingSession ? (
        <ContextCardPreview
          session={pendingSession}
          busy={busy}
          onDecide={handleContextDecision}
        />
      ) : (
        <form className="card form-grid" onSubmit={handleIntakeSubmit}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <h2 style={{ margin: 0, color: "var(--primary)", fontSize: "1.2rem" }}>
              Quick Check-In
            </h2>
            {user?.liveMode !== "need_support" && (
              <button type="button" className="btn btn-outline btn-sm" onClick={toggleNeedSupport} disabled={busy}>
                Set Status: Need Support
              </button>
            )}
          </div>

          <div>
            <label className="field-label">Abhi stress level kitna feel ho raha hai? ({stressBefore}/5)</label>
            <div className="stress-scale">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  className={`stress-btn ${stressBefore === num ? "selected" : ""}`}
                  onClick={() => setStressBefore(num)}
                >
                  {num}
                  <span>{STRESS_LABELS[num - 1]}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="field-label">Kya chal raha hai aaj? (Max 300 chars — raw text is never saved)</label>
            <textarea
              className="textarea"
              maxLength={300}
              required
              placeholder="e.g. Aaj hostel mein bahut akela lag raha hai, bas vent karna hai"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="muted" style={{ textAlign: "right", fontSize: "0.78rem" }}>
              {text.length}/300
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>
            {busy ? "Checking safely..." : "Check In & Find a Listener"}
          </button>
        </form>
      )}

      <HelplineModal
        tier={amberData ? "amber" : redData ? "red" : null}
        message={amberData?.prompt || redData?.message}
        resources={redData?.resources}
        amberOptions={amberData?.options}
        busy={busy}
        onAmberChoice={handleAmberChoice}
        onClose={() => setRedData(null)}
      />
    </div>
  );
}
