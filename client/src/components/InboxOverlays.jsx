import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import AvatarSvg from "./AvatarSvg.jsx";
import { SAFE_TOPICS } from "../constants/domain.js";
import { useInbox } from "../context/InboxContext.jsx";
import "../styles/notifications.css";

const SEEN_STORAGE_KEY = "sahaj_seen_notifications_v1";

function formatAlias(raw) {
  const s = String(raw || "Someone").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "Someone";
}

function getTopicLabel(topicId) {
  return SAFE_TOPICS.find((t) => t.id === topicId)?.label || "General Support";
}

function readSeenSet() {
  try {
    const raw = sessionStorage.getItem(SEEN_STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function writeSeenSet(set) {
  try {
    sessionStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // ignore storage errors
  }
}

export default function InboxOverlays() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    chats,
    activeChatId,
    toast,
    dismissToast,
    pauseToastTimer,
    resumeToastTimer,
    supportPrompt,
    dismissSupportPrompt,
    markChatRead,
    sendQuickReply,
  } = useInbox();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [seenIds, setSeenIds] = useState(() => readSeenSet());
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const anchorRef = useRef(null);
  const inputRef = useRef(null);

  const isOnChatPage =
    location.pathname === "/chats" || location.pathname.startsWith("/chat/");

  const markSeen = (sessionId) => {
    if (!sessionId) return;
    setSeenIds((prev) => {
      if (prev.has(sessionId)) return prev;
      const next = new Set(prev);
      next.add(sessionId);
      writeSeenSet(next);
      return next;
    });
  };

  const clearSeen = (sessionId) => {
    if (!sessionId) return;
    setSeenIds((prev) => {
      if (!prev.has(sessionId)) return prev;
      const next = new Set(prev);
      next.delete(sessionId);
      writeSeenSet(next);
      return next;
    });
  };

  // Once user opens a chat directly via /chats?open=... or /chat/:id, hide it from the envelope
  useEffect(() => {
    const params = new URLSearchParams(location.search || "");
    const openParam = params.get("open");
    const routeMatch = location.pathname.match(/^\/chat\/([^/]+)/);
    const currentId = openParam || routeMatch?.[1] || activeChatId;
    if (isOnChatPage && currentId) {
      markSeen(currentId);
    }
  }, [location.pathname, location.search, activeChatId, isOnChatPage]);

  // If a new live message/request arrives for a session, make sure it shows up again
  useEffect(() => {
    if (supportPrompt?.sessionId) clearSeen(supportPrompt.sessionId);
    if (toast?.sessionId) clearSeen(toast.sessionId);
  }, [supportPrompt?.sessionId, supportPrompt?.text, toast?.sessionId, toast?.text]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!dropdownOpen) return;
    const onOutside = (e) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [dropdownOpen]);

  // All users who need attention (unread, pending request, or unseen waiting seeker)
  const pendingItems = useMemo(() => {
    return chats
      .filter((c) => {
        if (c.isAi) return false;
        const isPending =
          c.role === "listener" && c.status === "awaiting_card_consent";
        const isUnread = (c.unreadCount || 0) > 0;
        const isUnseenWaiting =
          c.role === "listener" &&
          c.status === "active" &&
          !c.lastMessage &&
          !seenIds.has(c.id);
        return isPending || isUnread || isUnseenWaiting;
      })
      .map((c) => {
        const isPending = c.status === "awaiting_card_consent";
        const isUnread = (c.unreadCount || 0) > 0;
        return {
          id: c.id,
          alias: formatAlias(c.partner?.alias),
          avatarId: c.partner?.avatarId,
          isOnline: Boolean(c.partner?.isOnline),
          topic: getTopicLabel(c.topic),
          status: c.status,
          badge: isPending
            ? "Request"
            : isUnread
              ? `${c.unreadCount} new`
              : "Waiting",
          badgeTone: isUnread ? "unread" : "live",
          preview: c.lastMessage?.text
            ? `${c.lastMessage.isMine ? "You: " : ""}${c.lastMessage.text}`
            : c.safeSummary || "Support ke liye connect hua hai",
        };
      });
  }, [chats, seenIds]);

  const liveWidget = useMemo(() => {
    if (supportPrompt) {
      return {
        source: "prompt",
        sessionId: supportPrompt.sessionId,
        alias: formatAlias(supportPrompt.senderAlias),
        avatarId: supportPrompt.senderAvatarId,
        isOnline: true,
        topic: getTopicLabel(supportPrompt.topic),
        status: supportPrompt.status,
        badge:
          supportPrompt.type === "request" ? "Support Request" : "New Message",
        badgeTone: supportPrompt.type === "request" ? "live" : "unread",
        preview:
          supportPrompt.text ||
          supportPrompt.safeSummary ||
          "Aapko support ke liye select kiya gaya hai.",
        canReply: supportPrompt.status !== "awaiting_card_consent",
      };
    }

    if (toast) {
      return {
        source: "toast",
        sessionId: toast.sessionId,
        alias: formatAlias(toast.senderAlias),
        avatarId: toast.senderAvatarId,
        isOnline: true,
        topic: getTopicLabel(toast.topic),
        status: toast.status,
        badge: "New Message",
        badgeTone: "unread",
        preview: toast.text || "Sent you a message",
        canReply: toast.status !== "awaiting_card_consent",
      };
    }

    return null;
  }, [supportPrompt, toast]);

  useEffect(() => {
    setReply("");
    setFeedback(null);
    setBusy(false);
  }, [liveWidget?.sessionId]);

  function openConversation(sessionId, status) {
    markSeen(sessionId);
    setDropdownOpen(false);
    dismissToast();
    dismissSupportPrompt();
    void markChatRead(sessionId);
    if (status === "awaiting_card_consent") {
      navigate("/listener");
      return;
    }
    navigate(`/chats?open=${sessionId}`);
  }

  function handleMinimizeLive() {
    if (liveWidget?.source === "toast") dismissToast();
    if (liveWidget?.source === "prompt") dismissSupportPrompt();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!liveWidget || busy || !reply.trim()) return;
    setBusy(true);
    setFeedback(null);
    if (liveWidget.source === "toast") pauseToastTimer();

    const res = await sendQuickReply(liveWidget.sessionId, reply);
    setBusy(false);
    if (res.ok) {
      setReply("");
      markSeen(liveWidget.sessionId);
      setFeedback({
        type: "ok",
        text: `Reply ${liveWidget.alias} ko bhej diya ✓`,
      });
      if (liveWidget.source === "toast") resumeToastTimer(2200);
    } else {
      setFeedback({ type: "err", text: res.error });
    }
  }

  const showEnvelope = !isOnChatPage && pendingItems.length > 0;

  return (
    <>
      {/* Top-right Flying Envelope + Dropdown (even for 1 user) */}
      {showEnvelope && (
        <div className="flt-env-anchor" ref={anchorRef}>
          <button
            type="button"
            className="flt-env-btn is-alert"
            onClick={() => setDropdownOpen((v) => !v)}
            aria-label="Open incoming messages"
            aria-expanded={dropdownOpen}
            title="Messages & Support Requests"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="2" y="4" width="20" height="16" rx="3" />
              <path d="M22 7l-10 6L2 7" />
            </svg>
            <span className="flt-env-badge">{pendingItems.length}</span>
          </button>

          {dropdownOpen && (
            <div className="flt-drop" role="menu">
              <div className="flt-drop-head">
                <span>Messages</span>
                <span className="flt-drop-count">
                  {pendingItems.length}
                </span>
              </div>
              <div className="flt-drop-list">
                {pendingItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    className="flt-drop-item"
                    onClick={() => openConversation(item.id, item.status)}
                  >
                    <span className="flt-drop-avatar">
                      <AvatarSvg avatarId={item.avatarId} size={40} />
                      <span
                        className={`flt-dot ${item.isOnline ? "" : "offline"}`}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="flt-drop-info">
                      <span className="flt-drop-top">
                        <strong>{item.alias}</strong>
                        <span
                          className={`flt-badge ${
                            item.badgeTone === "unread" ? "unread" : ""
                          }`}
                        >
                          {item.badge}
                        </span>
                      </span>
                      <span className="flt-drop-topic">{item.topic}</span>
                      <span className="flt-drop-preview">{item.preview}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Centered Live Popup when a new message/request arrives right now */}
      {liveWidget && (
        <aside
          className="flt-dock"
          aria-label="Incoming support quick reply"
          onMouseEnter={() => {
            if (liveWidget.source === "toast") pauseToastTimer();
          }}
          onMouseLeave={() => {
            if (liveWidget.source === "toast" && !reply.trim() && !busy) {
              resumeToastTimer(4500);
            }
          }}
        >
          <div className="flt-head">
            <div className="flt-id">
              <div className="flt-avatar-wrap">
                <AvatarSvg avatarId={liveWidget.avatarId} size={38} />
                <span className="flt-dot" aria-hidden="true" />
              </div>
              <div className="flt-meta">
                <div className="flt-name-line">
                  <strong>{liveWidget.alias}</strong>
                  <span
                    className={`flt-badge ${
                      liveWidget.badgeTone === "unread" ? "unread" : ""
                    }`}
                  >
                    {liveWidget.badge}
                  </span>
                </div>
                <span className="flt-sub">{liveWidget.topic}</span>
              </div>
            </div>

            <div className="flt-head-btns">
              <button
                type="button"
                className="flt-icon-btn"
                onClick={() =>
                  openConversation(liveWidget.sessionId, liveWidget.status)
                }
                title="Open full chat"
                aria-label="Open full chat"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M15 3h6v6" />
                  <path d="M10 14L21 3" />
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                </svg>
              </button>
              <button
                type="button"
                className="flt-icon-btn"
                onClick={handleMinimizeLive}
                title="Close"
                aria-label="Close popup"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                >
                  <path d="M5 12h14" />
                </svg>
              </button>
            </div>
          </div>

          <div className="flt-body">
            <p className="flt-bubble">{liveWidget.preview}</p>
          </div>

          {liveWidget.canReply ? (
            <div className="flt-composer">
              <form className="flt-form" onSubmit={handleSubmit}>
                <input
                  ref={inputRef}
                  type="text"
                  className="flt-input"
                  maxLength={500}
                  placeholder={`Message ${liveWidget.alias}...`}
                  value={reply}
                  onFocus={() => {
                    if (liveWidget.source === "toast") pauseToastTimer();
                  }}
                  onBlur={() => {
                    if (
                      liveWidget.source === "toast" &&
                      !reply.trim() &&
                      !busy
                    ) {
                      resumeToastTimer(4500);
                    }
                  }}
                  onChange={(e) => {
                    setReply(e.target.value);
                    if (feedback) setFeedback(null);
                    if (liveWidget.source === "toast") pauseToastTimer();
                  }}
                />
                <button
                  type="submit"
                  className="flt-send-btn"
                  disabled={busy || !reply.trim()}
                  aria-label="Send reply"
                  title="Send"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M22 2L11 13" />
                    <path d="M22 2l-7 20-4-9-9-4 20-7z" />
                  </svg>
                </button>
              </form>
              {feedback && (
                <span className={`flt-note ${feedback.type}`}>
                  {feedback.text}
                </span>
              )}
            </div>
          ) : (
            <div className="flt-pending-actions">
              <button
                type="button"
                className="flt-btn-ghost"
                onClick={handleMinimizeLive}
              >
                Later
              </button>
              <button
                type="button"
                className="flt-btn-primary"
                onClick={() =>
                  openConversation(liveWidget.sessionId, liveWidget.status)
                }
              >
                Open Listener Hub →
              </button>
            </div>
          )}
        </aside>
      )}
    </>
  );
}
