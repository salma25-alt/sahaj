import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_AVATAR_ID } from "../constants/avatars.js";
import { DEFAULT_THEME_ID } from "../constants/themes.js";
import { useAuth } from "./AuthContext.jsx";

const THEME_STORAGE_KEY = "sahaj_global_theme";

const DEFAULT_USER_PREFS = {
  avatarId: DEFAULT_AVATAR_ID,
  bio: "",
  fontSize: "normal",
  reducedMotion: false,
  soundEnabled: true,
  defaultIntent: "vent",
  showTyping: true,
  quickExitEnabled: false,
};

const PreferencesContext = createContext(null);

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function PreferencesProvider({ children }) {
  const { user } = useAuth();
  const lastEscRef = useRef(0);

  const userKey = useMemo(
    () => `sahaj_prefs_${user?.id || user?._id || user?.anonymousAlias || "guest"}`,
    [user?.id, user?._id, user?.anonymousAlias]
  );

  const [theme, setThemeState] = useState(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) || DEFAULT_THEME_ID;
    } catch {
      return DEFAULT_THEME_ID;
    }
  });

  const [prefs, setPrefs] = useState(() => ({
    ...DEFAULT_USER_PREFS,
    ...safeRead(userKey, {}),
  }));

  useEffect(() => {
    const stored = safeRead(userKey, {});
    setPrefs({
      ...DEFAULT_USER_PREFS,
      ...stored,
      ...(user?.avatarId ? { avatarId: user.avatarId } : {}),
      ...(typeof user?.bio === "string" ? { bio: user.bio } : {}),
    });
  }, [userKey, user?.avatarId, user?.bio]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-font", prefs.fontSize);
    document.documentElement.setAttribute(
      "data-motion",
      prefs.reducedMotion ? "reduced" : "normal"
    );
  }, [prefs.fontSize, prefs.reducedMotion]);

  // Double-tap Escape within 800ms (Shift+Esc is blocked by Chrome Task Manager on Linux)
  useEffect(() => {
    if (!prefs.quickExitEnabled) return undefined;
    const onKeyDown = (e) => {
      if (e.key !== "Escape" || e.repeat) return;
      const now = Date.now();
      if (now - lastEscRef.current < 800) {
        window.location.replace("https://www.wikipedia.org");
      } else {
        lastEscRef.current = now;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [prefs.quickExitEnabled]);

  const setTheme = useCallback((nextTheme) => {
    setThemeState(nextTheme);
  }, []);

  const updatePrefs = useCallback(
    (patch) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        try {
          localStorage.setItem(userKey, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    [userKey]
  );

  const resetGrowthData = useCallback(() => {
    const growthKey = `sahaj_growth_${user?.anonymousAlias || "guest"}`;
    try {
      localStorage.removeItem(growthKey);
    } catch {
      // Ignore
    }
  }, [user?.anonymousAlias]);

  return (
    <PreferencesContext.Provider
      value={{
        theme,
        setTheme,
        prefs,
        updatePrefs,
        resetGrowthData,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error("usePreferences must be used inside PreferencesProvider");
  return ctx;
}
