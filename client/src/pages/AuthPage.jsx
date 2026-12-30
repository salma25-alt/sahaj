import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AGE_BRACKETS, LANGUAGES, SAFE_TOPICS } from "../constants/domain.js";
import { useAuth } from "../context/AuthContext.jsx";
import { apiRequest } from "../services/api.js";

export default function AuthPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState("login");
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [registrationToken, setRegistrationToken] = useState("");
  const [anonymousAlias, setAnonymousAlias] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("hinglish");
  const [ageBracket, setAgeBracket] = useState("18-22");
  const [canSupportTopics, setCanSupportTopics] = useState(["exam_placement", "hostel_loneliness"]);
  const [openToGeneralListen, setOpenToGeneralListen] = useState(true);
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);

  function toggleTopic(id) {
    setCanSupportTopics((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        token: "",
        body: { email: email.trim(), password },
      });
      setSession(data.token, data.user);
      navigate("/home");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestOtp(e) {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      await apiRequest("/auth/request-otp", {
        method: "POST",
        token: "",
        body: { email: email.trim() },
      });
      setInfo("OTP sent! (In local dev, check the backend terminal for your 6-digit OTP.)");
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await apiRequest("/auth/verify-otp", {
        method: "POST",
        token: "",
        body: { email: email.trim(), otp: otp.trim() },
      });
      setRegistrationToken(data.registrationToken);
      setInfo("College email verified. It is hashed immediately — never stored in plaintext.");
      setStep(3);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setError("");
    if (!isAdultConfirmed) {
      setError("Please confirm you are 18+ to use Sahaj.");
      return;
    }
    setBusy(true);
    try {
      const data = await apiRequest("/auth/register", {
        method: "POST",
        token: "",
        body: {
          registrationToken,
          password,
          anonymousAlias: anonymousAlias.trim(),
          isAdultConfirmed,
          preferredLanguage,
          ageBracket,
          canSupportTopics,
          openToGeneralListen,
        },
      });
      setSession(data.token, data.user);
      navigate("/home");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-hero">
        <h1>Calm, anonymous peer chat</h1>
        <p>Verified 18+ college students. Zero plaintext emails. Ephemeral chats wiped on close.</p>
      </div>

      <div className="card">
        <div className="tab-switch">
          <button
            type="button"
            className={`tab-btn ${mode === "login" ? "active" : ""}`}
            onClick={() => {
              setMode("login");
              setError("");
              setInfo("");
            }}
          >
            Login
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === "register" ? "active" : ""}`}
            onClick={() => {
              setMode("register");
              setError("");
              setInfo("");
            }}
          >
            Join anonymously
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {info && <div className="alert alert-success">{info}</div>}

        {mode === "login" ? (
          <form className="form-grid" onSubmit={handleLogin}>
            <div>
              <label className="field-label">College Email</label>
              <input
                className="input"
                type="email"
                required
                placeholder="you@college.ac.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">Password</label>
              <input
                className="input"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Signing in..." : "Sign in"}
            </button>
          </form>
        ) : step === 1 ? (
          <form className="form-grid" onSubmit={handleRequestOtp}>
            <div>
              <label className="field-label">Step 1/3 — College Email</label>
              <input
                className="input"
                type="email"
                required
                placeholder="student@college.ac.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Sending OTP..." : "Send 6-digit OTP"}
            </button>
          </form>
        ) : step === 2 ? (
          <form className="form-grid" onSubmit={handleVerifyOtp}>
            <div>
              <label className="field-label">Step 2/3 — Enter OTP for {email}</label>
              <input
                className="input"
                type="text"
                required
                maxLength={6}
                placeholder="6-digit OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
            </div>
            <div className="action-row" style={{ marginTop: 0 }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? "Verifying..." : "Verify OTP"}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setStep(1)}>
                Back
              </button>
            </div>
          </form>
        ) : (
          <form className="form-grid" onSubmit={handleRegister}>
            <div className="two-col">
              <div>
                <label className="field-label">Anonymous Alias</label>
                <input
                  className="input"
                  required
                  placeholder="e.g. QuietSky"
                  value={anonymousAlias}
                  onChange={(e) => setAnonymousAlias(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Password (8+ chars)</label>
                <input
                  className="input"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <div className="two-col">
              <div>
                <label className="field-label">Language</label>
                <select
                  className="select"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Age Bracket</label>
                <select
                  className="select"
                  value={ageBracket}
                  onChange={(e) => setAgeBracket(e.target.value)}
                >
                  {AGE_BRACKETS.map((age) => (
                    <option key={age} value={age}>
                      {age}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="field-label">Topics you feel okay listening on</label>
              <div className="chip-grid">
                {SAFE_TOPICS.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    className={`topic-chip ${canSupportTopics.includes(topic.id) ? "selected" : ""}`}
                    onClick={() => toggleTopic(topic.id)}
                  >
                    {topic.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="check-row">
              <input
                type="checkbox"
                checked={openToGeneralListen}
                onChange={(e) => setOpenToGeneralListen(e.target.checked)}
              />
              <span>Open to general listening if someone just wants to vent.</span>
            </label>

            <label className="check-row">
              <input
                type="checkbox"
                checked={isAdultConfirmed}
                onChange={(e) => setIsAdultConfirmed(e.target.checked)}
              />
              <span>I confirm I am 18 years or older (non-clinical peer support space).</span>
            </label>

            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Creating account..." : "Create Anonymous Account"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
