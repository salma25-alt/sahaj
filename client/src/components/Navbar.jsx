import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useInbox } from "../context/InboxContext.jsx";
import { usePreferences } from "../context/PreferencesContext.jsx";
import { apiRequest } from "../services/api.js";
import { updateGrowthStep } from "../utils/growthTracker.js";
import AvatarSvg from "./AvatarSvg.jsx";
import SahajMark from "./SahajMark.jsx";
import "../styles/navbar.css";

export default function Navbar() {
  const { user } = useAuth();
  const { totalUnread = 0, pendingListenerCount = 0 } = useInbox();
  const { prefs } = usePreferences();
  const location = useLocation();
  const [peak, setPeak] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Auto-track user journey across routes (deep breath stays manual)
  useEffect(() => {
    const alias = user?.anonymousAlias;
    if (!alias) return;
    if (location.pathname === "/listener") {
      updateGrowthStep(alias, "listen", true);
    } else if (
      location.pathname.startsWith("/chat/") ||
      location.pathname.startsWith("/warmup/")
    ) {
      updateGrowthStep(alias, "chat", true);
    }
  }, [location.pathname, user?.anonymousAlias]);

  useEffect(() => {
    let active = true;
    apiRequest("/sessions/peak-hours", { token: "" })
      .then((data) => {
        if (active) setPeak(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const profileActive =
    location.pathname.startsWith("/profile") ||
    location.pathname === "/settings" ||
    location.pathname === "/achievements";

  const modeClass =
    user?.liveMode === "ready_to_listen"
      ? "listen"
      : user?.liveMode === "need_support"
        ? "support"
        : "offline";

  const modeTitle =
    user?.liveMode === "ready_to_listen"
      ? "Mode: Ready to Listen"
      : user?.liveMode === "need_support"
        ? "Mode: Need Support"
        : "Mode: Offline";

  const navItems = [
    ...(user
      ? [
          { to: "/home", label: "Home" },
          { to: "/listener", label: "Listener Hub", badge: pendingListenerCount },
          { to: "/chats", label: "Chats", badge: totalUnread },
        ]
      : []),
    { to: "/how", label: "How It Works" },
    { to: "/metrics", label: "Community" },
  ];

  const isNavActive = (to) =>
    to === "/chats"
      ? location.pathname === "/chats" || location.pathname.startsWith("/chat/")
      : location.pathname === to;

  const statusLabel = peak
    ? peak.isOpen
      ? peak.isDemoOverride
        ? "Listeners Open"
        : "Peak Open"
      : "Quiet Hours"
    : "";

  return (
    <header className="navbar sahaj-navbar no-print">
      <div className="sn-inner">
        <Link to={user ? "/home" : "/auth"} className="sn-brand">
          <span className="sn-brand-mark" aria-hidden="true">
            <SahajMark size={24} className="sn-brand-svg" />
          </span>
          <span className="sn-brand-word">
            Sa<span>haj</span>
          </span>
        </Link>

        <nav className="sn-links" aria-label="Main navigation">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`sn-link ${isNavActive(item.to) ? "active" : ""}`}
            >
              <span>{item.label}</span>
              {item.badge > 0 && (
                <span
                  className="sn-unread-badge"
                  aria-label={`${item.badge} unread messages`}
                >
                  {item.badge > 9 ? "9+" : item.badge}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <div className="sn-right">
          {peak && (
            <span
              className={`sn-status sn-status-desktop ${peak.isOpen ? "open" : ""}`}
              title={peak.windowLabel}
            >
              <i className="sn-live-dot" />
              {statusLabel}
            </span>
          )}

          {user && (
            <Link
              to="/profile"
              className={`sn-user-btn ${profileActive ? "active" : ""}`}
              title={`${modeTitle} — Open Profile & Settings`}
            >
              <span className="sn-avatar-wrap">
                <AvatarSvg avatarId={prefs.avatarId} size={28} />
                <i className={`sn-mode-dot ${modeClass}`} />
              </span>
              <span className="sn-user-name">{user.anonymousAlias}</span>
              <span className="sn-caret" aria-hidden="true">▾</span>
            </Link>
          )}

          <button
            type="button"
            className="sn-burger"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? (
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            ) : (
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <>
          <div
            className="sn-mobile-backdrop"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <nav className="sn-mobile-drawer" aria-label="Mobile navigation">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`sn-mobile-link ${isNavActive(item.to) ? "active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                <span>{item.label}</span>
                {item.badge > 0 && (
                  <span
                    className="sn-unread-badge"
                    aria-label={`${item.badge} unread messages`}
                  >
                    {item.badge > 9 ? "9+" : item.badge}
                  </span>
                )}
              </Link>
            ))}
            {user && (
              <Link
                to="/settings"
                className={`sn-mobile-link ${location.pathname === "/settings" ? "active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                Settings &amp; Themes
              </Link>
            )}
            {peak && (
              <div className="sn-mobile-status">
                <span className={`sn-status ${peak.isOpen ? "open" : ""}`}>
                  <i className="sn-live-dot" />
                  {statusLabel}
                </span>
              </div>
            )}
          </nav>
        </>
      )}
    </header>
  );
}
