import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest, getStoredToken, setStoredToken } from "../services/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getStoredToken()));

  const logout = useCallback(() => {
    setStoredToken("");
    setToken("");
    setUser(null);
  }, []);

  const refreshMe = useCallback(async (overrideToken) => {
    const activeToken = overrideToken !== undefined ? overrideToken : getStoredToken();
    if (!activeToken) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const data = await apiRequest("/auth/me", { token: activeToken });
      setUser(data.user);
      return data.user;
    } catch (err) {
      if (err.status === 401) {
        logout();
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    if (token) {
      void refreshMe(token);
    } else {
      setLoading(false);
    }
  }, [token, refreshMe]);

  const setSession = useCallback((newToken, newUser) => {
    setStoredToken(newToken);
    setToken(newToken);
    setUser(newUser);
    setLoading(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        loading,
        setUser,
        setSession,
        refreshMe,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
