import { useState } from "react";
import { Link } from "react-router-dom";
import AvatarPickerModal from "../components/AvatarPickerModal.jsx";
import AvatarSvg from "../components/AvatarSvg.jsx";
import { AGE_BRACKETS, LANGUAGES, SAFE_TOPICS } from "../constants/domain.js";
import { useAuth } from "../context/AuthContext.jsx";
import { usePreferences } from "../context/PreferencesContext.jsx";
import { apiRequest } from "../services/api.js";
import { inspectDemoText } from "../utils/safetySandbox.js";

const MAX_TOPICS = 3;

export default function EditProfilePage() {
  const { user, refreshMe } = useAuth();
  const { prefs, updatePrefs } = usePreferences();

  const [avatarId, setAvatarId] = useState(prefs.avatarId);
  const [bio, setBio] = useState(prefs.bio);
  const [alias, setAlias] = useState(user?.anonymousAlias || "");
  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferredLanguage || "hinglish");
  const [ageBracket, setAgeBracket] = useState(user?.ageBracket || "18-22");
  const [topics, setTopics] = useState(user?.canSupportTopics || ["exam_placement"]);
  const [openToGeneral, setOpenToGeneral] = useState(Boolean(user?.openToGeneralListen ?? true));

  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [newEmail, setNewEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [emailStep, setEmailStep] = useState(1);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMsg, setEmailMsg] = useState("");
  const [emailErr, setEmailErr] = useState("");

  function toggleTopic(id) {
    setTopics((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= MAX_TOPICS) return prev;
      return [...prev, id];
    });
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setError("");
    setNotice("");

    const cleanAlias = alias.trim();
    const cleanBio = bio.trim();

    if (cleanAlias.length < 3 || cleanAlias.length > 20) {
      setError("Nickname 3 se 20 characters ke beech hona chahiye.");
      return;
    }

    const aliasCheck = inspectDemoText(cleanAlias);
    if (aliasCheck.status === "blocked" || aliasCheck.status === "red") {
      setError("Safety check: nickname mein phone number, link, ya @handle nahi rakh sakte.");
      return;
    }
    if (cleanBio) {
      const bioCheck = inspectDemoText(cleanBio);
      if (bioCheck.status === "blocked" || bioCheck.status === "red") {
        setError("Safety check: bio mein phone number, email, link, ya @handle allowed nahi hai.");
        return;
      }
    }
    if (topics.length === 0) {
      setError("Kam se kam 1 topic choose karein (max 3).");
      return;
    }

    // Save local display preferences immediately
    updatePrefs({ avatarId, bio: cleanBio });

    setSaving(true);
    try {
      await apiRequest("/users/profile", {
        method: "PATCH",
        body: {
          anonymousAlias: cleanAlias,
          avatarId,
          bio: cleanBio,
          preferredLanguage,
          ageBracket,
          canSupportTopics: topics.slice(0, MAX_TOPICS),
          openToGeneralListen: openToGeneral,
        },
      });
      await refreshMe();
      setNotice("Profile saved to database!");
    } catch (err) {
      if (err.status === 404) {
        setNotice("Avatar & bio saved in browser! Nickname/topics DB sync ke liye backend route connect karna baaki hai.");
      } else {
        setError(err.message);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleRequestEmailOtp(e) {
    e.preventDefault();
    setEmailErr("");
    setEmailMsg("");
    setEmailBusy(true);
    try {
      await apiRequest("/users/email/request-otp", {
        method: "POST",
        body: { newEmail: newEmail.trim() },
      });
      setEmailMsg("OTP bhej diya gaya hai! (Local dev mein backend terminal check karein.)");
      setEmailStep(2);
    } catch (err) {
      setEmailErr(
        err.status === 404
          ? "Backend email-change route abhi connect nahi hai — next step mein wire kar denge."
          : err.message
      );
    } finally {
      setEmailBusy(false);
    }
  }

  async function handleVerifyEmailOtp(e) {
    e.preventDefault();
    setEmailErr("");
    setEmailBusy(true);
    try {
      await apiRequest("/users/email/verify", {
        method: "POST",
        body: { newEmail: newEmail.trim(), otp: otp.trim() },
      });
      setEmailMsg("New college email verified & hashed safely! Purana hash replace ho gaya.");
      setEmailStep(1);
      setNewEmail("");
      setOtp("");
    } catch (err) {
      setEmailErr(err.message);
    } finally {
      setEmailBusy(false);
    }
  }

  return (
    <div className="stack">
      <Link to="/profile" className="page-crumb">← Back to Profile</Link>

      <div className="home-split">
        <form className="card form-grid" onSubmit={handleSaveProfile}>
          <div>
            <span className="section-tag">Edit Profile</span>
            <h1 style={{ margin: "0 0 4px", fontSize: "1.45rem" }}>Personalize your anonymous profile</h1>
            <p className="muted" style={{ margin: 0, fontSize: "0.86rem" }}>
              Pick a preset avatar (real photo uploads disabled), tweak your nickname, and set matching topics.
            </p>
          </div>

          {error && <div className="alert alert-error">{error}</div>}
          {notice && <div className="alert alert-success">{notice}</div>}

          <div className="info-row">
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <AvatarSvg avatarId={avatarId} size={58} />
              <div>
                <strong style={{ display: "block" }}>Profile Avatar</strong>
                <span className="muted" style={{ fontSize: "0.78rem" }}>Preset illustrated icons only (no real photos)</span>
              </div>
            </div>
            <button type="button" className="btn btn-soft btn-sm" onClick={() => setPickerOpen(true)}>
              Choose Avatar
            </button>
          </div>

          <div className="two-col">
            <div>
              <label className="field-label">Username / Nickname</label>
              <input
                className="input"
                required
                maxLength={20}
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
                placeholder="e.g. QuietSky"
              />
            </div>
            <div>
              <label className="field-label">Age Bracket</label>
              <select className="select" value={ageBracket} onChange={(e) => setAgeBracket(e.target.value)}>
                {AGE_BRACKETS.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="field-label">Short Bio / Calm Note (max 120 chars)</label>
            <input
              className="input"
              maxLength={120}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="e.g. Here to listen calmly over exam stress & hostel life"
            />
          </div>

          <div>
            <label className="field-label">Preferred Language</label>
            <select className="select" value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)}>
              {LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </div>

          <div>
            <div className="label-row">
              <label className="field-label">Topics you can support others with</label>
              <span className="count-pill">{topics.length}/{MAX_TOPICS} max</span>
            </div>
            <div className="chip-grid">
              {SAFE_TOPICS.map((t) => {
                const selected = topics.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={!selected && topics.length >= MAX_TOPICS}
                    className={`topic-chip ${selected ? "selected" : ""}`}
                    onClick={() => toggleTopic(t.id)}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="check-row">
            <input type="checkbox" checked={openToGeneral} onChange={(e) => setOpenToGeneral(e.target.checked)} />
            <span>Open to general listening if someone just wants to vent.</span>
          </label>

          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Saving..." : "Save Profile Changes"}
          </button>
        </form>

        <aside className="stack">
          <div className="card form-grid">
            <div>
              <span className="section-tag">Email Privacy</span>
              <h2 style={{ margin: "0 0 4px", fontSize: "1.18rem" }}>Update College Email</h2>
              <p className="muted" style={{ margin: 0, fontSize: "0.82rem" }}>
                Your email is verified and kept private. Verify a new email with OTP if you want to update it.
              </p>
            </div>

            {emailErr && <div className="alert alert-amber">{emailErr}</div>}
            {emailMsg && <div className="alert alert-success">{emailMsg}</div>}

            {emailStep === 1 ? (
              <form className="form-grid" onSubmit={handleRequestEmailOtp}>
                <input
                  className="input"
                  type="email"
                  required
                  placeholder="new-email@college.ac.in"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                />
                <button type="submit" className="btn btn-soft btn-sm" disabled={emailBusy}>
                  {emailBusy ? "Sending..." : "Send OTP to New Email"}
                </button>
              </form>
            ) : (
              <form className="form-grid" onSubmit={handleVerifyEmailOtp}>
                <input
                  className="input"
                  required
                  maxLength={6}
                  placeholder="6-digit OTP"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                />
                <div className="action-row">
                  <button type="submit" className="btn btn-primary btn-sm" disabled={emailBusy}>
                    {emailBusy ? "Verifying..." : "Verify & Update"}
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setEmailStep(1)}>
                    Back
                  </button>
                </div>
              </form>
            )}
          </div>
        </aside>
      </div>

      {pickerOpen && (
        <AvatarPickerModal
          currentId={avatarId}
          onSelect={(id) => setAvatarId(id)}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
