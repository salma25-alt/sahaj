import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ModeToggle from "../components/ModeToggle.jsx";
import { INTENTS } from "../constants/domain.js";
import { THEMES } from "../constants/themes.js";
import { useAuth } from "../context/AuthContext.jsx";
import { usePreferences } from "../context/PreferencesContext.jsx";

export default function SettingsPage() {
  const { logout } = useAuth();
  const { theme, setTheme, prefs, updatePrefs, resetGrowthData } = usePreferences();
  const navigate = useNavigate();

  const [msg, setMsg] = useState("");
  const [confirmLogout, setConfirmLogout] = useState(false);

  function handleResetChecklist() {
    resetGrowthData();
    setMsg("Daily Growth Path checklist cleared.");
  }

  function handleLogoutConfirm() {
    logout();
    navigate("/auth");
  }

  function handleQuickExitNow() {
    window.location.replace("https://www.wikipedia.org");
  }

  return (
    <div className="stack">
      <Link to="/profile" className="page-crumb">← Back to Profile</Link>

      <ModeToggle compact />

      <section className="card">
        <span className="section-tag">Appearance</span>
        <h1 style={{ margin: "0 0 4px", fontSize: "1.42rem" }}>Choose your calm theme</h1>
        <p className="muted" style={{ margin: "0 0 14px", fontSize: "0.86rem" }}>
          All themes stay soft, gentle, and easy on the eyes — switches live across the whole app.
        </p>

        <div className="theme-grid">
          {THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`theme-card ${theme === item.id ? "active" : ""}`}
              onClick={() => setTheme(item.id)}
            >
              <div className="swatch-row">
                {item.swatches.map((hex) => (
                  <span key={hex} className="swatch-dot" style={{ backgroundColor: hex }} />
                ))}
              </div>
              <strong style={{ display: "block", fontSize: "0.94rem" }}>
                {item.name} {theme === item.id ? "✓" : ""}
              </strong>
              <small className="muted">{item.desc}</small>
            </button>
          ))}
        </div>
      </section>

      {msg && <div className="alert alert-success">{msg}</div>}

      <div className="home-split">
        <section className="card">
          <span className="section-tag">Essential Settings</span>
          <h2 style={{ margin: "0 0 6px", fontSize: "1.2rem" }}>Comfort &amp; Chat Preferences</h2>

          <div className="setting-row">
            <div>
              <strong>Readable Text Size</strong>
              <small>Larger text for relaxed late-night reading</small>
            </div>
            <select
              className="select setting-select"
              value={prefs.fontSize}
              onChange={(e) => updatePrefs({ fontSize: e.target.value })}
            >
              <option value="normal">Normal</option>
              <option value="large">Comfort Large</option>
            </select>
          </div>

          <div className="setting-row">
            <div>
              <strong>Default Support Intent</strong>
              <small>Pre-selected style when sharing a check-in</small>
            </div>
            <select
              className="select setting-select"
              value={prefs.defaultIntent}
              onChange={(e) => updatePrefs({ defaultIntent: e.target.value })}
            >
              {INTENTS.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </div>

          <div className="setting-row">
            <div>
              <strong>Reduce Animations</strong>
              <small>Minimizes pulsing &amp; transitions across pages</small>
            </div>
            <button
              type="button"
              className={`switch-btn ${prefs.reducedMotion ? "on" : ""}`}
              onClick={() => updatePrefs({ reducedMotion: !prefs.reducedMotion })}
              aria-label="Toggle reduced motion"
            >
              <span className="switch-knob" />
            </button>
          </div>

          <div className="setting-row">
            <div>
              <strong>Share Typing Indicator</strong>
              <small>Let your peer know when you are composing</small>
            </div>
            <button
              type="button"
              className={`switch-btn ${prefs.showTyping ? "on" : ""}`}
              onClick={() => updatePrefs({ showTyping: !prefs.showTyping })}
              aria-label="Toggle typing indicator"
            >
              <span className="switch-knob" />
            </button>
          </div>

          <div className="setting-row">
            <div>
              <strong>Quick Exit (Double-tap Esc)</strong>
              <small>Press Esc twice quickly to open Wikipedia for privacy</small>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleQuickExitNow}
              >
                Exit Now
              </button>
              <button
                type="button"
                className={`switch-btn ${prefs.quickExitEnabled ? "on" : ""}`}
                onClick={() => updatePrefs({ quickExitEnabled: !prefs.quickExitEnabled })}
                aria-label="Toggle quick exit shortcut"
              >
                <span className="switch-knob" />
              </button>
            </div>
          </div>
        </section>

        <aside className="stack">
          <div className="card form-grid">
            <span className="section-tag">Account &amp; Privacy</span>
            <Link to="/profile/edit" className="btn btn-soft btn-sm">Edit Alias, Avatar &amp; Email</Link>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleResetChecklist}>
              Reset Daily Growth Path
            </button>
            <a href="tel:14416" className="btn btn-outline btn-sm">Call Tele-MANAS (14416)</a>

            {!confirmLogout ? (
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmLogout(true)}>
                Log Out of Sahaj
              </button>
            ) : (
              <div className="alert alert-amber" style={{ margin: 0 }}>
                <p style={{ margin: "0 0 8px", fontSize: "0.82rem" }}>Sure you want to sign out of this tab?</p>
                <div className="action-row">
                  <button type="button" className="btn btn-danger btn-sm" onClick={handleLogoutConfirm}>
                    Yes, Log Out
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirmLogout(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
