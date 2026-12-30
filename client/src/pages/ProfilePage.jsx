import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AvatarPickerModal from "../components/AvatarPickerModal.jsx";
import AvatarSvg from "../components/AvatarSvg.jsx";
import ModeToggle from "../components/ModeToggle.jsx";
import StarRating from "../components/StarRating.jsx";
import { TOPIC_LABEL_MAP } from "../constants/domain.js";
import { THEMES } from "../constants/themes.js";
import { useAuth } from "../context/AuthContext.jsx";
import { usePreferences } from "../context/PreferencesContext.jsx";
import { apiRequest } from "../services/api.js";
import { getBadgeProgress } from "../utils/badgeSvg.js";

export default function ProfilePage() {
  const { user, logout, refreshMe } = useAuth();
  const { prefs, theme, updatePrefs } = usePreferences();
  const navigate = useNavigate();

  const [badge, setBadge] = useState(null);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    apiRequest("/users/listener-badge")
      .then((data) => setBadge(data))
      .catch(() => {});
  }, []);

  const progress = getBadgeProgress(badge);
  const activeTheme = THEMES.find((t) => t.id === theme) || THEMES[0];

  const ratingAvg = badge?.ratingAvg ?? user?.ratingAvg ?? null;
  const ratingCount = badge?.ratingCount ?? user?.ratingCount ?? 0;

  let growthDone = 0;
  try {
    const raw = JSON.parse(localStorage.getItem(`sahaj_growth_${user?.anonymousAlias || "guest"}`) || "{}");
    growthDone = Object.values(raw).filter(Boolean).length;
  } catch {
    growthDone = 0;
  }

  async function handleAvatarSelect(nextId) {
    updatePrefs({ avatarId: nextId });
    setStatusMsg("");
    try {
      await apiRequest("/users/profile", {
        method: "PATCH",
        body: { avatarId: nextId },
      });
      await refreshMe();
      setStatusMsg("Avatar updated and saved!");
    } catch {
      setStatusMsg("Avatar updated locally (sync will retry when server restarts).");
    }
  }

  function handleLogout() {
    logout();
    navigate("/auth");
  }

  return (
    <div className="stack">
      {statusMsg && <div className="alert alert-success">{statusMsg}</div>}

      <section className="profile-hero">
        <div className="profile-identity">
          <button
            type="button"
            className="avatar-edit-trigger"
            onClick={() => setAvatarModalOpen(true)}
            title="Change anonymous avatar"
          >
            <AvatarSvg avatarId={prefs.avatarId} size={86} />
            <span className="avatar-edit-badge" aria-hidden="true">✎</span>
          </button>

          <div>
            <div className="profile-name-row">
              <h1>{user?.anonymousAlias}</h1>
              <span className="verified-chip">
                {user?.listenerQuizPassedAt ? "Quiz-Ready Listener" : "Peer Member"}
              </span>
            </div>
            <p className="profile-bio">
              {prefs.bio || "Add a short calm bio in Edit Profile — no names, phone numbers, or socials."}
            </p>
            <StarRating
              rating={ratingAvg}
              count={ratingCount}
              completedChats={progress.chats}
            />
          </div>
        </div>

        <div className="action-row">
          <Link to="/profile/edit" className="btn btn-primary btn-sm">Edit Profile</Link>
          <Link to="/settings" className="btn btn-outline btn-sm">Settings</Link>
        </div>
      </section>

      <ModeToggle />

      <section className="profile-kpi-grid">
        <div className="kpi-tile">
          <strong>{progress.chats}</strong>
          <span>Completed Chats</span>
        </div>
        <div className="kpi-tile">
          <strong>{progress.mins}m</strong>
          <span>Verified Listening</span>
        </div>
        <div className="kpi-tile">
          <strong>{progress.unlockedMilestones.length}</strong>
          <span>Certificates Unlocked</span>
        </div>
        <div className="kpi-tile">
          <strong>{growthDone}/5</strong>
          <span>Daily Growth Steps</span>
        </div>
      </section>

      <section className="profile-menu-grid">
        <Link to="/achievements" className="menu-card">
          <span className="menu-icon">🏅</span>
          <div>
            <strong>My Badges &amp; Certificates</strong>
            <small>
              {progress.earned
                ? `${progress.tierName} — ${progress.unlockedMilestones.length} certificate(s) unlocked`
                : `${progress.positiveUsers}/10 unique good reviews (${progress.minStars}★+) to unlock 10+ certificate`}
            </small>
          </div>
        </Link>

        <Link to="/profile/edit" className="menu-card">
          <span className="menu-icon">✏️</span>
          <div>
            <strong>Edit Name, Avatar &amp; Email</strong>
            <small>Change preset avatar, nickname, bio, topics &amp; email OTP</small>
          </div>
        </Link>

        <Link to="/settings" className="menu-card">
          <span className="menu-icon">🎨</span>
          <div>
            <strong>Theme &amp; App Settings</strong>
            <small>Active: {activeTheme.name} · font, motion, privacy &amp; Quick Exit</small>
          </div>
        </Link>

        <Link to="/listener" className="menu-card">
          <span className="menu-icon">🎧</span>
          <div>
            <strong>Listener Hub</strong>
            <small>{user?.listenerQuizPassedAt ? "Switch Ready to Listen / Need Support" : "Take the 3-scenario empathy quiz"}</small>
          </div>
        </Link>
      </section>

      <section className="home-split">
        <div className="card">
          <span className="section-tag">Account Details</span>
          <h2 style={{ margin: "0 0 12px", fontSize: "1.18rem" }}>Identity &amp; Matching Setup</h2>
          <div className="info-rows">
            <div className="info-row">
              <span>Anonymous Nickname</span>
              <strong>{user?.anonymousAlias}</strong>
            </div>
            <div className="info-row">
              <span>College Email</span>
              <strong>Verified · Securely Hashed</strong>
            </div>
            <div className="info-row">
              <span>Preferred Language</span>
              <strong style={{ textTransform: "capitalize" }}>{user?.preferredLanguage || "hinglish"}</strong>
            </div>
            <div className="info-row">
              <span>Age Bracket</span>
              <strong>{user?.ageBracket || "18-22"}</strong>
            </div>
            <div className="info-row">
              <span>Support Topics</span>
              <div className="tag-row" style={{ margin: 0 }}>
                {(user?.canSupportTopics || []).map((t) => (
                  <span key={t} className="meta-tag">{TOPIC_LABEL_MAP[t] || t}</span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <aside className="card" style={{ display: "grid", gap: 12, alignContent: "start" }}>
          <span className="section-tag">Session &amp; Safety</span>
          <p className="muted" style={{ margin: 0, fontSize: "0.84rem" }}>
            Your profile never exposes a real name, phone number, or photo to peers. Chats wipe automatically on close.
          </p>
          <a href="tel:14416" className="helpline-item">
            <span>Tele-MANAS 24x7</span>
            <span>14416</span>
          </a>
          <button type="button" className="btn btn-danger btn-sm" onClick={handleLogout}>
            Log Out
          </button>
        </aside>
      </section>

      {avatarModalOpen && (
        <AvatarPickerModal
          currentId={prefs.avatarId}
          onSelect={handleAvatarSelect}
          onClose={() => setAvatarModalOpen(false)}
        />
      )}
    </div>
  );
}
