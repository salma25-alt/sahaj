import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { apiRequest } from "../services/api.js";

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [peak, setPeak] = useState(null);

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

  function handleLogout() {
    logout();
    navigate("/auth");
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to={user ? "/home" : "/auth"} className="brand-link">
          <span className="brand-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 3C17 6 19 12 12 21C5 12 7 6 12 3Z"
                fill="#244B3C"
              />
            </svg>
          </span>
          <span>Sahaj</span>
        </Link>

        <nav className="nav-links">
          {peak && (
            <span className={`nav-pill ${peak.isOpen ? "open" : ""}`}>
              {peak.isOpen
                ? peak.isDemoOverride
                  ? "Demo Hours Open"
                  : `Peak Open · ${peak.windowLabel}`
                : `Closed · ${peak.windowLabel}`}
            </span>
          )}

          {user ? (
            <>
              <Link
                to="/home"
                className={`nav-link ${location.pathname === "/home" ? "active" : ""}`}
              >
                Check-In
              </Link>
              <Link
                to="/listener"
                className={`nav-link ${location.pathname === "/listener" ? "active" : ""}`}
              >
                Listener
              </Link>
              <Link
                to="/metrics"
                className={`nav-link ${location.pathname === "/metrics" ? "active" : ""}`}
              >
                Impact
              </Link>
              <span className="nav-pill">{user.anonymousAlias}</span>
              <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <Link
              to="/metrics"
              className={`nav-link ${location.pathname === "/metrics" ? "active" : ""}`}
            >
              Impact
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
