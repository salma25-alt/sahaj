import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext.jsx";
import { apiRequest } from "../services/api.js";
import { createChatSocket } from "../services/socket.js";

const InboxContext = createContext(null);

export function InboxProvider({ children }) {
  const { user, token } = useAuth();
  const location = useLocation();

  const [chats, setChats] = useState([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [loadingChats, setLoadingChats] = useState(false);
  const [activeChatId, setActiveChatId] = useState(null);
  const [socket, setSocket] = useState(null);
  const [toast, setToast] = useState(null);
  const [supportPrompt, setSupportPrompt] = useState(null);

  const locationRef = useRef(location.pathname);
  const activeChatRef = useRef(activeChatId);
  const toastTimerRef = useRef(null);
  const socketRef = useRef(null);

  useEffect(() => {
    locationRef.current = location.pathname;
  }, [location.pathname]);

  useEffect(() => {
    activeChatRef.current = activeChatId;
  }, [activeChatId]);

  const myId = user?.id || user?._id || "";

  const refreshChats = useCallback(async () => {
    if (!token || !user) {
      setChats([]);
      setTotalUnread(0);
      return;
    }
    setLoadingChats(true);
    try {
      const data = await apiRequest("/sessions/chats");
      setChats(Array.isArray(data.chats) ? data.chats : []);
      setTotalUnread(Number(data.totalUnread) || 0);
    } catch {
      // Keep previous list on transient network blip
    } finally {
      setLoadingChats(false);
    }
  }, [token, user]);

  const markChatRead = useCallback(
    async (sessionId) => {
      if (!sessionId || !token) return;
      setChats((prev) => {
        const next = prev.map((c) =>
          c.id === sessionId ? { ...c, unreadCount: 0 } : c
        );
        setTotalUnread(next.reduce((sum, c) => sum + (c.unreadCount || 0), 0));
        return next;
      });
      try {
        await apiRequest(`/sessions/${sessionId}/read`, { method: "POST" });
      } catch {
        // Ignore non-blocking read sync error
      }
    },
    [token]
  );

  const sendQuickReply = useCallback(
    (sessionId, rawText) => {
      const clean = String(rawText || "").trim();
      if (!sessionId) {
        return Promise.resolve({ ok: false, error: "Chat session missing." });
      }
      if (!clean) {
        return Promise.resolve({ ok: false, error: "Pehle reply type karo." });
      }
      const s = socketRef.current;
      if (!s || !s.connected) {
        return Promise.resolve({
          ok: false,
          error: "Connection reconnect ho raha hai — Open Chat se reply bhejo.",
        });
      }

      return new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          resolve({
            ok: false,
            error: "Reply bhejne mein timeout ho gaya. Open Chat try karo.",
          });
        }, 8000);

        s.emit("chat:message", { sessionId, text: clean }, (res) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);

          if (res?.escalated) {
            void refreshChats();
            resolve({
              ok: false,
              escalated: true,
              error: "Safety alert — heavy distress mein helpline 14416 available hai.",
            });
            return;
          }
          if (res?.blocked) {
            resolve({
              ok: false,
              blocked: true,
              error:
                res.userHint ||
                "Safety check: phone number, email, link, ya @handle allow nahi hai.",
            });
            return;
          }
          if (!res?.ok) {
            resolve({
              ok: false,
              error: res?.error || "Message send nahi ho paya.",
            });
            return;
          }

          void markChatRead(sessionId);
          void refreshChats();
          resolve({ ok: true, message: res.message });
        });
      });
    },
    [markChatRead, refreshChats]
  );

  const pauseToastTimer = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const resumeToastTimer = useCallback((ms = 5500) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, ms);
  }, []);

  const showToast = useCallback((payload) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(payload);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 9000);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const dismissSupportPrompt = useCallback(() => {
    setSupportPrompt(null);
  }, []);

  useEffect(() => {
    if (!token || !user) {
      setChats([]);
      setTotalUnread(0);
      setToast(null);
      setSupportPrompt(null);
      socketRef.current = null;
      setSocket(null);
      return;
    }

    void refreshChats();
    const s = createChatSocket();
    socketRef.current = s;
    setSocket(s);

    const isViewingSession = (sessionId) => {
      const path = locationRef.current || "";
      if (path === `/chat/${sessionId}`) return true;
      if (path.startsWith("/chats") && activeChatRef.current === sessionId) {
        return true;
      }
      return false;
    };

    const handleNewMessage = (payload) => {
      if (!payload?.sessionId) return;
      if (payload.senderId && myId && payload.senderId === myId) {
        void refreshChats();
        return;
      }

      const viewingNow = isViewingSession(payload.sessionId);
      void refreshChats();

      if (viewingNow) {
        void markChatRead(payload.sessionId);
        return;
      }

      showToast({
        sessionId: payload.sessionId,
        senderAlias: payload.senderAlias || "Anonymous peer",
        senderAvatarId: payload.senderAvatarId || "minimal_default",
        senderRole: payload.senderRole || "seeker",
        topic: payload.topic || "general_vent",
        text: payload.text || "Sent you a message",
        status: payload.status || "active",
      });

      if (payload.senderRole === "seeker") {
        setSupportPrompt({
          type: "message",
          sessionId: payload.sessionId,
          senderAlias: payload.senderAlias || "Anonymous peer",
          senderAvatarId: payload.senderAvatarId || "minimal_default",
          topic: payload.topic || "general_vent",
          text: payload.text || "",
          safeSummary: "",
          status: payload.status || "active",
        });
      }

      if (
        typeof document !== "undefined" &&
        document.hidden &&
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        try {
          new Notification(`${payload.senderAlias || "Someone"} on Sahaj`, {
            body: payload.text || "Sent you a new message",
          });
        } catch {
          // Ignore browser notification failure
        }
      }
    };

    const handleSupportRequest = (payload) => {
      if (!payload?.sessionId) return;
      void refreshChats();

      const viewingNow = isViewingSession(payload.sessionId);
      if (viewingNow) return;

      setSupportPrompt({
        type: "request",
        eventType: payload.eventType || "matched",
        sessionId: payload.sessionId,
        senderAlias: payload.senderAlias || "Anonymous peer",
        senderAvatarId: payload.senderAvatarId || "minimal_default",
        topic: payload.topic || "general_vent",
        text: "",
        safeSummary: payload.safeSummary || "",
        status: payload.status || "awaiting_card_consent",
      });
    };

    const handleInboxUpdated = () => {
      void refreshChats();
    };

    const handleConnect = () => {
      void refreshChats();
    };

    s.on("connect", handleConnect);
    s.on("inbox:new_message", handleNewMessage);
    s.on("inbox:support_request", handleSupportRequest);
    s.on("inbox:updated", handleInboxUpdated);

    const onFocus = () => void refreshChats();
    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener("focus", onFocus);
      s.off("connect", handleConnect);
      s.off("inbox:new_message", handleNewMessage);
      s.off("inbox:support_request", handleSupportRequest);
      s.off("inbox:updated", handleInboxUpdated);
      s.disconnect();
      socketRef.current = null;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [token, user, myId, refreshChats, markChatRead, showToast]);

  const pendingListenerCount = useMemo(
    () =>
      chats.filter(
        (c) =>
          !c.isAi &&
          c.role === "listener" &&
          c.status === "awaiting_card_consent"
      ).length,
    [chats]
  );

  const value = useMemo(
    () => ({
      chats,
      totalUnread,
      pendingListenerCount,
      loadingChats,
      activeChatId,
      setActiveChatId,
      socket,
      refreshChats,
      markChatRead,
      sendQuickReply,
      toast,
      dismissToast,
      pauseToastTimer,
      resumeToastTimer,
      supportPrompt,
      dismissSupportPrompt,
    }),
    [
      chats,
      totalUnread,
      pendingListenerCount,
      loadingChats,
      activeChatId,
      socket,
      refreshChats,
      markChatRead,
      sendQuickReply,
      toast,
      dismissToast,
      pauseToastTimer,
      resumeToastTimer,
      supportPrompt,
      dismissSupportPrompt,
    ]
  );

  return (
    <InboxContext.Provider value={value}>{children}</InboxContext.Provider>
  );
}

export function useInbox() {
  const ctx = useContext(InboxContext);
  if (!ctx) throw new Error("useInbox must be used inside InboxProvider");
  return ctx;
}
