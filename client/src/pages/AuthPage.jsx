import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AGE_BRACKETS, LANGUAGES, SAFE_TOPICS } from "../constants/domain.js";
import { useAuth } from "../context/AuthContext.jsx";
import { apiRequest } from "../services/api.js";
import "../styles/auth.css";

const MAX_TOPICS = 3;

function EyeIcon({ visible }) {
  if (visible) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function HeroIllustration() {
  return (
    <svg viewBox="0 0 280 205" fill="none" aria-hidden="true">
      <circle cx="140" cy="104" r="82" fill="var(--bg-subtle, #eef5f9)" />
      <circle cx="140" cy="104" r="60" fill="var(--bg-surface, #ffffff)" opacity="0.72" />

      {/* Calm Horizon Dawn center emblem */}
      <path
        d="M108 102a32 32 0 0 1 64 0Z"
        fill="var(--primary, #2563a6)"
        opacity="0.92"
      />
      <rect x="92" y="110" width="96" height="11" rx="5.5" fill="var(--teal, #1f9d95)" />
      <rect x="108" y="127" width="64" height="9" rx="4.5" fill="var(--teal, #1f9d95)" opacity="0.45" />
      <rect x="122" y="142" width="36" height="7" rx="3.5" fill="var(--teal, #1f9d95)" opacity="0.24" />

      {/* Left floating peer bubble */}
      <rect x="26" y="64" width="66" height="44" rx="14" fill="var(--bg-surface, #ffffff)" stroke="var(--border, #d2e1ed)" strokeWidth="2" />
      <circle cx="48" cy="86" r="3.5" fill="var(--teal, #1f9d95)" />
      <circle cx="59" cy="86" r="3.5" fill="var(--teal, #1f9d95)" opacity="0.65" />
      <circle cx="70" cy="86" r="3.5" fill="var(--teal, #1f9d95)" opacity="0.38" />

      {/* Right floating peer bubble */}
      <rect x="188" y="114" width="68" height="46" rx="14" fill="var(--bg-surface, #ffffff)" stroke="var(--border, #d2e1ed)" strokeWidth="2" />
      <path d="M204 131h36M204 143h24" stroke="var(--primary, #2563a6)" strokeWidth="4" strokeLinecap="round" opacity="0.72" />

      {/* Subtle ambient dots */}
      <circle cx="204" cy="54" r="6" fill="var(--teal, #1f9d95)" opacity="0.28" />
      <circle cx="74" cy="152" r="5" fill="var(--primary, #2563a6)" opacity="0.2" />
      <circle cx="140" cy="36" r="4" fill="var(--primary, #2563a6)" opacity="0.22" />
    </svg>
  );
}

export default function AuthPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const authRef = useRef(null);
  const regEmailRef = useRef(null);

  const [mode, setMode] = useState("login");
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [registrationToken, setRegistrationToken] = useState("");
  const [anonymousAlias, setAnonymousAlias] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("hinglish");
  const [ageBracket, setAgeBracket] = useState("18-22");
  const [canSupportTopics, setCanSupportTopics] = useState([]);
  const [openToGeneralListen, setOpenToGeneralListen] = useState(true);
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
    setInfo("");
    setShowPassword(false);
  }

  function handleStartFreeChat() {
    switchMode("register");
    authRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => {
      regEmailRef.current?.focus({ preventScroll: true });
    }, 320);
  }

  function resetToEmailStep() {
    setStep(1);
    setOtp("");
    setRegistrationToken("");
    setError("");
    setInfo("");
  }

  function toggleTopic(id) {
    setError("");
    setCanSupportTopics((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= MAX_TOPICS) return prev;
      return [...prev, id];
    });
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setInfo("");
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

  async function sendOtpCode() {
    setError("");
    setInfo("");
    setBusy(true);
    try {
      await apiRequest("/auth/request-otp", {
        method: "POST",
        token: "",
        body: { email: email.trim() },
      });
      setInfo("6-digit verification code aapke email par bhej diya gaya hai — inbox ya Spam check karein.");
      setResendCooldown(30);
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestOtp(e) {
    e.preventDefault();
    await sendOtpCode();
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    if (otp.length !== 6) {
      setError("Please enter the 6-digit verification code.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const data = await apiRequest("/auth/verify-otp", {
        method: "POST",
        token: "",
        body: { email: email.trim(), otp: otp.trim() },
      });
      setRegistrationToken(data.registrationToken);
      setInfo("");
      setShowPassword(false);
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
    if (canSupportTopics.length === 0) {
      setError("Pick at least 1 topic you can support others with (max 3).");
      return;
    }
    if (!isAdultConfirmed) {
      setError("Please confirm you are 18+ to join Sahaj.");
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
          canSupportTopics: canSupportTopics.slice(0, MAX_TOPICS),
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

  const formHeading =
    mode === "login"
      ? {
          title: "Welcome back",
          sub: "Apni conversations aur support inbox continue karne ke liye sign in karein.",
        }
      : step === 1
        ? {
            title: "Join Anonymously",
            sub: "Sirf 3 quick steps mein safe peer support space join karein.",
          }
        : step === 2
          ? {
              title: "Verify your email",
              sub: "Inbox mein aaya 6-digit code neeche enter karein.",
            }
          : {
              title: "Set up your alias",
              sub: "Naam ki jagah yeh alias dikhega — apna password aur support topics chunein.",
            };

  return (
    <div className="sa-page">
      {/* Top Welcome Hero */}
      <section className="sa-hero">
        <div className="sa-hero-copy">
          <span className="sa-eyebrow">Free · Anonymous · 18+ College Peers</span>
          <h1>
            Need someone to <span>just listen</span> today?
          </h1>
          <p>
            No awkward forms, no real names, no phone numbers. Talk freely in Hinglish, Hindi, or English with a caring fellow student — your conversations stay organized in your private Chats inbox.
          </p>
          <div className="sa-hero-actions">
            <button type="button" className="sa-btn-hero-primary" onClick={handleStartFreeChat}>
              Start Free Chat
            </button>
            <Link to="/how" className="sa-btn-hero-outline">
              See How Safety Works
            </Link>
          </div>
        </div>

        <div className="sa-hero-art">
          <HeroIllustration />
        </div>
      </section>

      {/* Balanced 2-Column Content */}
      <div className="sa-main-grid" ref={authRef}>
        <section className="sa-auth-card" aria-label="Authentication form">
          <div className="sa-tabs" role="tablist" aria-label="Sign in or join anonymously">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`sa-tab ${mode === "login" ? "active" : ""}`}
              onClick={() => switchMode("login")}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`sa-tab ${mode === "register" ? "active" : ""}`}
              onClick={() => switchMode("register")}
            >
              Join Anonymously
            </button>
          </div>

          <div className="sa-heading">
            <h2>{formHeading.title}</h2>
            <p>{formHeading.sub}</p>
          </div>

          {error && (
            <div className="sa-alert sa-alert-error" role="alert">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="sa-alert sa-alert-info" role="status">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
              <span>{info}</span>
            </div>
          )}

          {mode === "login" ? (
            <form className="sa-form" onSubmit={handleLogin}>
              <div className="sa-field">
                <label className="sa-label" htmlFor="login-email">Email address</label>
                <input
                  id="login-email"
                  className="sa-input"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@college.ac.in"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="sa-field">
                <label className="sa-label" htmlFor="login-password">Password</label>
                <div className="sa-pw-wrap">
                  <input
                    id="login-password"
                    className="sa-input"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="sa-pw-toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    title={showPassword ? "Hide password" : "Show password"}
                  >
                    <EyeIcon visible={showPassword} />
                  </button>
                </div>
              </div>

              <button type="submit" className="sa-submit" disabled={busy}>
                {busy ? "Signing in..." : "Continue to Sahaj"}
              </button>

              <div className="sa-foot-row">
                <span>New to Sahaj?</span>
                <button type="button" className="sa-link-btn" onClick={() => switchMode("register")}>
                  Create an account
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="sa-stepper" aria-label="Signup progress">
                {[
                  { num: 1, label: "Email" },
                  { num: 2, label: "OTP" },
                  { num: 3, label: "Alias" },
                ].map((s) => {
                  const status = step === s.num ? "active" : step > s.num ? "done" : "";
                  return (
                    <div key={s.num} className={`sa-step ${status}`}>
                      <span className="sa-step-num">{step > s.num ? "✓" : s.num}</span>
                      <span>{s.label}</span>
                    </div>
                  );
                })}
              </div>

              {step === 1 && (
                <form className="sa-form" onSubmit={handleRequestOtp}>
                  <div className="sa-field">
                    <label className="sa-label" htmlFor="reg-email">College or personal email</label>
                    <input
                      ref={regEmailRef}
                      id="reg-email"
                      className="sa-input"
                      type="email"
                      autoComplete="email"
                      required
                      placeholder="student@college.ac.in"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                    <p className="sa-hint">
                      Verification code yahan bheja jayega — yeh kisi aur user ko nahi dikhega.
                    </p>
                  </div>

                  <button type="submit" className="sa-submit" disabled={busy}>
                    {busy ? "Sending code..." : "Send 6-Digit Code"}
                  </button>

                  <div className="sa-foot-row">
                    <span>Already have an account?</span>
                    <button type="button" className="sa-link-btn" onClick={() => switchMode("login")}>
                      Sign in
                    </button>
                  </div>
                </form>
              )}

              {step === 2 && (
                <form className="sa-form" onSubmit={handleVerifyOtp}>
                  <div className="sa-email-pill">
                    <strong>{email.trim()}</strong>
                    <button type="button" className="sa-link-btn" onClick={resetToEmailStep}>
                      Change
                    </button>
                  </div>

                  <div className="sa-field">
                    <label className="sa-label" htmlFor="reg-otp">6-digit verification code</label>
                    <input
                      id="reg-otp"
                      className="sa-input sa-otp-input"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      maxLength={6}
                      placeholder="••••••"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    />
                  </div>

                  <button type="submit" className="sa-submit" disabled={busy || otp.length !== 6}>
                    {busy ? "Verifying..." : "Verify & Continue"}
                  </button>

                  <div className="sa-resend-row">
                    <span>Code nahi mila?</span>
                    <button
                      type="button"
                      className="sa-link-btn"
                      disabled={busy || resendCooldown > 0}
                      onClick={() => void sendOtpCode()}
                    >
                      {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
                    </button>
                  </div>
                </form>
              )}

              {step === 3 && (
                <form className="sa-form" onSubmit={handleRegister}>
                  <div className="sa-two-col">
                    <div className="sa-field">
                      <label className="sa-label" htmlFor="reg-alias">Anonymous alias</label>
                      <input
                        id="reg-alias"
                        className="sa-input"
                        required
                        minLength={3}
                        maxLength={24}
                        placeholder="e.g. QuietSky"
                        value={anonymousAlias}
                        onChange={(e) => setAnonymousAlias(e.target.value)}
                      />
                    </div>

                    <div className="sa-field">
                      <label className="sa-label" htmlFor="reg-password">Password (8+ chars)</label>
                      <div className="sa-pw-wrap">
                        <input
                          id="reg-password"
                          className="sa-input"
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          required
                          minLength={8}
                          placeholder="Create password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="sa-pw-toggle"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          title={showPassword ? "Hide password" : "Show password"}
                        >
                          <EyeIcon visible={showPassword} />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="sa-two-col">
                    <div className="sa-field">
                      <label className="sa-label" htmlFor="reg-lang">Language</label>
                      <select
                        id="reg-lang"
                        className="sa-select"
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

                    <div className="sa-field">
                      <label className="sa-label" htmlFor="reg-age">Age group</label>
                      <select
                        id="reg-age"
                        className="sa-select"
                        value={ageBracket}
                        onChange={(e) => setAgeBracket(e.target.value)}
                      >
                        {AGE_BRACKETS.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="sa-field">
                    <div className="sa-label-row">
                      <span className="sa-label">Topics you can support others with</span>
                      <span className="sa-count-pill">
                        {canSupportTopics.length}/{MAX_TOPICS} max
                      </span>
                    </div>
                    <p className="sa-hint">
                      Jab kisi ko in topics par help chahiye hogi, match karte waqt yeh preferences dekhi jaati hain.
                    </p>
                    <div className="sa-chips">
                      {SAFE_TOPICS.map((topic) => {
                        const isSelected = canSupportTopics.includes(topic.id);
                        return (
                          <button
                            key={topic.id}
                            type="button"
                            aria-pressed={isSelected}
                            disabled={!isSelected && canSupportTopics.length >= MAX_TOPICS}
                            className={`sa-chip ${isSelected ? "selected" : ""}`}
                            onClick={() => toggleTopic(topic.id)}
                          >
                            {isSelected && <span aria-hidden="true">✓</span>}
                            <span>{topic.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="sa-checks">
                    <label className="sa-check">
                      <input
                        type="checkbox"
                        checked={openToGeneralListen}
                        onChange={(e) => setOpenToGeneralListen(e.target.checked)}
                      />
                      <span>Open to general listening if someone just wants to vent.</span>
                    </label>
                    <label className="sa-check">
                      <input
                        type="checkbox"
                        checked={isAdultConfirmed}
                        onChange={(e) => setIsAdultConfirmed(e.target.checked)}
                      />
                      <span>I confirm I am 18+ (non-clinical peer support space).</span>
                    </label>
                  </div>

                  <button type="submit" className="sa-submit" disabled={busy}>
                    {busy ? "Creating account..." : "Create Anonymous Account"}
                  </button>

                  <div className="sa-foot-row">
                    <button type="button" className="sa-link-btn" onClick={resetToEmailStep}>
                      Use a different email
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>

        {/* Right Stacked Trust Cards */}
        <aside className="sa-trust-stack" aria-label="Why Sahaj feels safe">
          <div className="sa-trust-card">
            <span className="sa-trust-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
            <div className="sa-trust-body">
              <strong>Real 1-on-1 Peer Listening</strong>
              <span>Quiz-verified 18+ students aur calm AI warmup support.</span>
            </div>
          </div>

          <div className="sa-trust-card">
            <span className="sa-trust-icon teal" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </span>
            <div className="sa-trust-body">
              <strong>Private by Design</strong>
              <span>Email kisi profile par nahi dikhta; phone numbers &amp; social handles auto-block hote hain.</span>
            </div>
          </div>

          <div className="sa-trust-card">
            <span className="sa-trust-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </span>
            <div className="sa-trust-body">
              <strong>Organized Chat Inbox</strong>
              <span>Active aur purani conversations seedha aapke private Chats section mein milti hain.</span>
            </div>
          </div>

          <div className="sa-trust-card">
            <span className="sa-trust-icon warm" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="6" />
                <path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11" />
              </svg>
            </span>
            <div className="sa-trust-body">
              <strong>Want to Be a Listener Too?</strong>
              <span>3-question empathy quiz pass karke verified listening badges earn kar sakte ho.</span>
              <div className="sa-trust-links">
                <Link to="/how">How it works →</Link>
                <Link to="/metrics">Community impact</Link>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
