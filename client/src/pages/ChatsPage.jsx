import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AvatarSvg from "../components/AvatarSvg.jsx";
import HelplineModal from "../components/HelplineModal.jsx";
import ReviewModal from "../components/ReviewModal.jsx";
import { SAFE_TOPICS } from "../constants/domain.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useInbox } from "../context/InboxContext.jsx";
import { apiRequest } from "../services/api.js";
import "../styles/chats.css";

function formatAlias(raw) {
  const s = String(raw || "Anonymous peer").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "Anonymous peer";
}

function getTopicLabel(topicId) {
  return SAFE_TOPICS.find((t) => t.id === topicId)?.label || "General Support";
}

function formatListTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const diffMin = Math.floor((now - d) / 60000);
  if (diffMin < 1) return "now";
  if (diffMin < 60) return `${diffMin}m`;
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function formatBubbleTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDayLabel(iso) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function statusMeta(chat) {
  if (chat.isAi) return { label: "AI", cls: "ai" };
  if (chat.status === "active") return { label: "Live", cls: "active" };
  if (chat.status === "awaiting_card_consent") {
    return { label: "Waiting", cls: "waiting" };
  }
  if (chat.canSend) return { label: "Saved", cls: "active" };
  return { label: "Closed", cls: "ended" };
}

function BackArrowIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4 20-7z" />
    </svg>
  );
}

function DoubleTickIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12l5 5L18 6" />
      <path d="M8 12l5 5 9-9" />
    </svg>
  );
}

export default function ChatsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const {
    chats,
    loadingChats,
    socket,
    setActiveChatId,
    refreshChats,
    markChatRead,
  } = useInbox();
  const [searchParams, setSearchParams] = useSearchParams();

  const myId = user?.id || user?._id || "";
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("all");
  const [selectedId, setSelectedId] = useState(() => searchParams.get("open") || null);
  const [mobileShowThread, setMobileShowThread] = useState(
    Boolean(searchParams.get("open"))
  );

  const [threadMeta, setThreadMeta] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [aiReplying, setAiReplying] = useState(false);
  const [sendHint, setSendHint] = useState("");
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [amberData, setAmberData] = useState(null);
  const [redData, setRedData] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  const bottomRef = useRef(null);
  const typingTimerRef = useRef(null);
  const partnerTypingTimerRef = useRef(null);

  useEffect(() => {
    const paramId = searchParams.get("open");
    if (paramId && paramId !== selectedId) {
      setSelectedId(paramId);
      setMobileShowThread(true);
    }
  }, [searchParams, selectedId]);

  useEffect(() => {
    if (!selectedId && chats.length > 0 && window.innerWidth > 768) {
      setSelectedId(chats[0].id);
    }
  }, [chats, selectedId]);

  useEffect(() => {
    setActiveChatId(selectedId || null);
    return () => setActiveChatId(null);
  }, [selectedId, setActiveChatId]);

  const loadThread = useCallback(
    async (chatId) => {
      if (!chatId) {
        setThreadMeta(null);
        setMessages([]);
        setAiReplying(false);
        return;
      }
      setLoadingThread(true);
      setSendHint("");
      setPartnerTyping(false);
      setAiReplying(false);
      try {
        const data = await apiRequest(`/sessions/${chatId}/messages`);
        setThreadMeta(data.session);
        setMessages(Array.isArray(data.messages) ? data.messages : []);
        void markChatRead(chatId);
      } catch (err) {
        setSendHint(err.message || "Could not load conversation.");
        setThreadMeta(null);
        setMessages([]);
      } finally {
        setLoadingThread(false);
      }
    },
    [markChatRead]
  );

  useEffect(() => {
    void loadThread(selectedId);
  }, [selectedId, loadThread]);

  useEffect(() => {
    if (!socket || !selectedId || !threadMeta?.canSend || threadMeta?.isAi) return;
    socket.emit("session:join", { sessionId: selectedId }, () => {});
  }, [socket, selectedId, threadMeta?.canSend, threadMeta?.isAi]);

  useEffect(() => {
    if (!socket || !selectedId || threadMeta?.isAi) return;

    const mergeMessage = (msg) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    };

    const onChatMessage = (msg) => {
      mergeMessage(msg);
      if (msg.senderId && msg.senderId !== myId) void markChatRead(selectedId);
    };

    const onInboxMessage = (payload) => {
      if (payload.sessionId !== selectedId) return;
      mergeMessage({
        id: payload.messageId,
        senderId: payload.senderId,
        senderAlias: payload.senderAlias,
        senderType: "user",
        text: payload.text,
        retracted: false,
        createdAt: payload.createdAt,
      });
      if (payload.senderId !== myId) void markChatRead(selectedId);
    };

    const onRetracted = ({ messageIds = [] }) => {
      const idSet = new Set(messageIds.map(String));
      setMessages((prev) =>
        prev.map((m) =>
          idSet.has(String(m.id))
            ? { ...m, retracted: true, text: "This message was removed for safety." }
            : m
        )
      );
    };

    const onTyping = ({ alias, isTyping }) => {
      if (alias === user?.anonymousAlias) return;
      setPartnerTyping(Boolean(isTyping));
      if (partnerTypingTimerRef.current) clearTimeout(partnerTypingTimerRef.current);
      if (isTyping) {
        partnerTypingTimerRef.current = setTimeout(() => setPartnerTyping(false), 3200);
      }
    };

    const onEscalated = (payload) => {
      setRedData(payload);
      setThreadMeta((prev) =>
        prev ? { ...prev, status: "ended", endReason: "safety_escalation", canSend: false } : prev
      );
      void refreshChats();
    };

    const onAmber = (payload) => setAmberData(payload);

    socket.on("chat:message", onChatMessage);
    socket.on("inbox:new_message", onInboxMessage);
    socket.on("chat:message_retracted", onRetracted);
    socket.on("partner:typing", onTyping);
    socket.on("safety:escalated", onEscalated);
    socket.on("safety:amber", onAmber);

    return () => {
      socket.off("chat:message", onChatMessage);
      socket.off("inbox:new_message", onInboxMessage);
      socket.off("chat:message_retracted", onRetracted);
      socket.off("partner:typing", onTyping);
      socket.off("safety:escalated", onEscalated);
      socket.off("safety:amber", onAmber);
      if (partnerTypingTimerRef.current) clearTimeout(partnerTypingTimerRef.current);
    };
  }, [socket, selectedId, threadMeta?.isAi, myId, user?.anonymousAlias, markChatRead, refreshChats]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, partnerTyping, aiReplying]);

  function handleSelectChat(chatId) {
    setSelectedId(chatId);
    setMobileShowThread(true);
    setSearchParams({ open: chatId }, { replace: true });
  }

  function handleBackFromThread() {
    if (window.innerWidth <= 768 && mobileShowThread) {
      setMobileShowThread(false);
      setSearchParams({}, { replace: true });
      return;
    }
    navigate("/home");
  }

  function handleDraftChange(e) {
    const val = e.target.value;
    setDraft(val);
    if (sendHint) setSendHint("");
    if (socket && selectedId && threadMeta?.canSend && !threadMeta?.isAi) {
      socket.emit("chat:typing", {
        sessionId: selectedId,
        isTyping: val.trim().length > 0,
      });
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        socket.emit("chat:typing", { sessionId: selectedId, isTyping: false });
      }, 1500);
    }
  }

  async function handleAiSend(clean) {
    const tempId = `tmp-${Date.now()}`;
    const historyToSend = messages.slice(-6).map((m) => ({
      role: m.senderType === "ai" || !m.senderId ? "assistant" : "user",
      text: m.text,
    }));

    setSending(true);
    setAiReplying(true);
    setSendHint("");
    setDraft("");
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
        senderId: myId,
        senderType: "user",
        senderAlias: user?.anonymousAlias || "You",
        text: clean,
        retracted: false,
        createdAt: new Date().toISOString(),
      },
    ]);

    try {
      const res = await apiRequest(`/sessions/${selectedId}/warmup-message`, {
        method: "POST",
        body: { text: clean, history: historyToSend },
      });

      if (res.escalated) {
        setRedData({ message: res.message, resources: res.resources });
        setThreadMeta((prev) =>
          prev
            ? { ...prev, status: "ended", endReason: "safety_escalation", canSend: false }
            : prev
        );
        void refreshChats();
        return;
      }

      if (res.safetyTier === "amber") {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setDraft(clean);
        setAmberData({ prompt: res.prompt || "Helpline 14416 is always open." });
        return;
      }

      setMessages((prev) => {
        let next = prev.filter((m) => m.id !== tempId);
        if (res.greetingMessage) {
          next = next.filter((m) => m.id !== "warmup-greeting");
          if (!next.some((m) => m.id === res.greetingMessage.id)) {
            next = [res.greetingMessage, ...next];
          }
        }
        if (res.userMessage && !next.some((m) => m.id === res.userMessage.id)) {
          next = [...next, res.userMessage];
        }
        if (res.aiMessage && !next.some((m) => m.id === res.aiMessage.id)) {
          next = [...next, res.aiMessage];
        } else if (res.reply && !res.aiMessage) {
          next = [
            ...next,
            {
              id: `ai-${Date.now()}`,
              senderId: null,
              senderType: "ai",
              senderAlias: "Sahaj Companion",
              text: res.reply,
              retracted: false,
              createdAt: new Date().toISOString(),
            },
          ];
        }
        return next;
      });
      void refreshChats();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(clean);
      setSendHint(err.message || "Could not send message.");
    } finally {
      setSending(false);
      setAiReplying(false);
    }
  }

  function handleSend(e) {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || !selectedId || sending || !threadMeta?.canSend) return;

    if (threadMeta.isAi) {
      void handleAiSend(clean);
      return;
    }

    if (!socket) return;
    setSending(true);
    setSendHint("");
    socket.emit("chat:typing", { sessionId: selectedId, isTyping: false });

    socket.emit("chat:message", { sessionId: selectedId, text: clean }, (ack) => {
      setSending(false);
      if (!ack?.ok) {
        if (ack?.userHint) setSendHint(ack.userHint);
        else if (ack?.error) setSendHint(ack.error);
        return;
      }
      setDraft("");
      if (ack.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === ack.message.id) ? prev : [...prev, ack.message]
        );
      }
      void refreshChats();
    });
  }

  const counts = useMemo(() => {
    const ongoing = chats.filter((c) =>
      c.isAi
        ? c.status === "ai_warmup"
        : c.status === "active" || c.status === "awaiting_card_consent"
    ).length;
    const past = chats.filter(
      (c) => c.status === "ended" || (c.isAi && c.status === "cancelled")
    ).length;
    const ai = chats.filter((c) => c.isAi).length;
    return { all: chats.length, ongoing, past, ai };
  }, [chats]);

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats.filter((c) => {
      if (tab === "ongoing") {
        const isOngoing = c.isAi
          ? c.status === "ai_warmup"
          : c.status === "active" || c.status === "awaiting_card_consent";
        if (!isOngoing) return false;
      }
      if (tab === "past") {
        const isPast = c.status === "ended" || (c.isAi && c.status === "cancelled");
        if (!isPast) return false;
      }
      if (tab === "ai" && !c.isAi) return false;
      if (!q) return true;
      const alias = c.partner?.alias?.toLowerCase() || "";
      const topic = getTopicLabel(c.topic).toLowerCase();
      const preview = c.lastMessage?.text?.toLowerCase() || "";
      const aiWord = c.isAi ? "ai companion warmup" : "";
      return (
        alias.includes(q) ||
        topic.includes(q) ||
        preview.includes(q) ||
        aiWord.includes(q)
      );
    });
  }, [chats, search, tab]);

  const messagesWithDates = useMemo(() => {
    const items = [];
    let lastDay = "";
    let prevSenderKey = "";
    for (const msg of messages) {
      const day = formatDayLabel(msg.createdAt);
      const isMine =
        msg.senderType === "ai"
          ? false
          : msg.senderId
            ? msg.senderId === myId
            : msg.senderAlias === user?.anonymousAlias;
      const senderKey = isMine
        ? "me"
        : msg.senderType === "ai"
          ? "ai"
          : msg.senderId || msg.senderAlias;
      const isNewDay = day !== lastDay;

      if (isNewDay) {
        items.push({ type: "date", key: `d-${day}-${msg.id}`, label: day });
        lastDay = day;
        prevSenderKey = "";
      }

      const isFirstInGroup = isNewDay || senderKey !== prevSenderKey;
      prevSenderKey = senderKey;

      items.push({
        type: "msg",
        key: msg.id,
        msg,
        isMine,
        isFirstInGroup,
      });
    }
    return items;
  }, [messages, myId, user?.anonymousAlias]);

  const selectedListMeta = chats.find((c) => c.id === selectedId) || null;
  const activeMeta = threadMeta || selectedListMeta;

  if (!loadingChats && chats.length === 0) {
    return (
      <div className="chats-page">
        <div className="chats-empty-state">
          <div className="chats-empty-icon" aria-hidden="true">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <h1>Abhi koi chat nahi hai</h1>
          <p>
            Aapki peer aur AI Companion conversations yahan WhatsApp ki tarah save rahengi — jab chaho tab continue kar sakte ho.
          </p>
          <div className="chats-empty-actions">
            <Link to="/home" className="chats-btn-primary">What&apos;s on your mind?</Link>
            <Link to="/listener" className="chats-btn-secondary">Open Listener Hub</Link>
          </div>
        </div>
      </div>
    );
  }

  const sm = activeMeta ? statusMeta(activeMeta) : null;
  const isAiChat = Boolean(activeMeta?.isAi);
  const canSendNow = Boolean(activeMeta?.canSend);
  const myReview = !isAiChat
    ? activeMeta?.myReview || selectedListMeta?.myReview || null
    : null;

  return (
    <div className="chats-page">
      <div className={`chats-shell ${mobileShowThread ? "show-thread" : ""}`}>
        {/* Left WhatsApp-style Sidebar */}
        <aside className="chats-sidebar" aria-label="Your conversations">
          <div className="chats-sidebar-head">
            <div className="chats-head-left">
              <Link to="/home" className="chats-back-btn" title="Back to listeners list / Home" aria-label="Back to Home">
                <BackArrowIcon />
              </Link>
              <div>
                <h1>Chats</h1>
                <span>
                  {chats.length} saved chat{chats.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>
            <Link to="/home" className="chats-new-btn" title="See matched listeners & AI">
              + New
            </Link>
          </div>

          <div className="chats-search-wrap">
            <div className="chats-search-box">
              <svg className="chats-search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                className="chats-search"
                placeholder="Search or start new chat"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="chats-filter-tabs" role="tablist" aria-label="Filter chats">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "all"}
              className={`chats-filter-tab ${tab === "all" ? "active" : ""}`}
              onClick={() => setTab("all")}
            >
              All ({counts.all})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "ongoing"}
              className={`chats-filter-tab ${tab === "ongoing" ? "active" : ""}`}
              onClick={() => setTab("ongoing")}
            >
              Live ({counts.ongoing})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "past"}
              className={`chats-filter-tab ${tab === "past" ? "active" : ""}`}
              onClick={() => setTab("past")}
            >
              Past ({counts.past})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "ai"}
              className={`chats-filter-tab ${tab === "ai" ? "active" : ""}`}
              onClick={() => setTab("ai")}
            >
              AI ({counts.ai})
            </button>
          </div>

          <div className="chats-list">
            {loadingChats && chats.length === 0 ? (
              <div className="chats-list-empty">Loading chats...</div>
            ) : filteredChats.length === 0 ? (
              <div className="chats-list-empty">No matching conversations.</div>
            ) : (
              filteredChats.map((chat) => {
                const isSelected = chat.id === selectedId;
                return (
                  <button
                    key={chat.id}
                    type="button"
                    className={`chats-item ${isSelected ? "selected" : ""} ${
                      chat.unreadCount > 0 ? "unread" : ""
                    }`}
                    onClick={() => handleSelectChat(chat.id)}
                  >
                    <div className="chats-item-avatar">
                      <AvatarSvg avatarId={chat.partner?.avatarId} size={44} />
                      {(chat.isAi || chat.status === "active" || chat.partner?.isOnline) && (
                        <span className="chats-online-dot" aria-hidden="true" />
                      )}
                    </div>

                    <div className="chats-item-main">
                      <div className="chats-item-top">
                        <span className="chats-item-name">
                          <strong>{formatAlias(chat.partner?.alias)}</strong>
                          {chat.isAi && <span className="chats-inline-tag">AI</span>}
                          {!chat.isAi && chat.myReview && (
                            <span className="chats-rating-chip" title="Your review">
                              ★ {chat.myReview.rating}
                            </span>
                          )}
                        </span>
                        <span className="chats-item-time">
                          {formatListTime(chat.lastMessage?.createdAt || chat.updatedAt)}
                        </span>
                      </div>

                      <div className="chats-item-bottom">
                        <span className="chats-item-preview">
                          {chat.lastMessage
                            ? `${chat.lastMessage.isMine ? "You: " : ""}${chat.lastMessage.text}`
                            : chat.status === "awaiting_card_consent"
                              ? "Waiting to approve context card..."
                              : getTopicLabel(chat.topic)}
                        </span>

                        {chat.unreadCount > 0 && (
                          <span className="chats-unread-pill">
                            {chat.unreadCount > 9 ? "9+" : chat.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right WhatsApp-style Conversation Thread */}
        <section className="chats-thread" aria-label="Conversation window">
          {!activeMeta ? (
            <div className="chats-thread-placeholder">
              <p>Left list se koi bhi peer ya AI chat select karo.</p>
            </div>
          ) : (
            <>
              <header className="chats-thread-head">
                <div className="chats-thread-id">
                  <button
                    type="button"
                    className="chats-back-btn"
                    onClick={handleBackFromThread}
                    title="Back to Home listeners list"
                    aria-label="Back to Home"
                  >
                    <BackArrowIcon />
                  </button>

                  {isAiChat ? (
                    <div className="chats-partner-link">
                      <div className="chats-head-avatar">
                        <AvatarSvg avatarId={activeMeta.partner?.avatarId} size={38} />
                        <span className="chats-online-dot" aria-hidden="true" />
                      </div>
                      <div className="chats-thread-copy">
                        <div className="chats-thread-title-row">
                          <strong>{formatAlias(activeMeta.partner?.alias)}</strong>
                          {sm && (
                            <span className={`chats-status-pill ${sm.cls}`}>
                              {sm.label}
                            </span>
                          )}
                        </div>
                        <span>online · {getTopicLabel(activeMeta.topic)}</span>
                      </div>
                    </div>
                  ) : (
                    <Link
                      to={`/peer/${activeMeta.partner?.id}`}
                      className="chats-partner-link"
                      title="View profile & reviews"
                    >
                      <div className="chats-head-avatar">
                        <AvatarSvg avatarId={activeMeta.partner?.avatarId} size={38} />
                        {activeMeta.partner?.isOnline && (
                          <span className="chats-online-dot" aria-hidden="true" />
                        )}
                      </div>
                      <div className="chats-thread-copy">
                        <div className="chats-thread-title-row">
                          <strong>{formatAlias(activeMeta.partner?.alias)}</strong>
                          {sm && (
                            <span className={`chats-status-pill ${sm.cls}`}>
                              {sm.label}
                            </span>
                          )}
                        </div>
                        <span>
                          {activeMeta.partner?.isOnline ? "online" : "saved chat"} · {getTopicLabel(activeMeta.topic)}
                        </span>
                      </div>
                    </Link>
                  )}
                </div>

                <div className="chats-head-actions">
                  {!isAiChat && activeMeta.status !== "awaiting_card_consent" && (
                    <button
                      type="button"
                      className="chats-review-btn"
                      onClick={() => setReviewOpen(true)}
                    >
                      ★ {myReview ? `${myReview.rating}/5` : "Review"}
                    </button>
                  )}
                  {isAiChat && canSendNow && (
                    <Link to={`/warmup/${activeMeta.id}`} className="chats-full-link">
                      Expand
                    </Link>
                  )}
                  {!isAiChat && canSendNow && (
                    <Link to={`/chat/${activeMeta.id}`} className="chats-full-link">
                      Expand
                    </Link>
                  )}
                  {!isAiChat && activeMeta.status === "awaiting_card_consent" && (
                    <Link
                      to={activeMeta.role === "listener" ? "/listener" : "/home"}
                      className="chats-full-link"
                    >
                      Open request
                    </Link>
                  )}
                </div>
              </header>

              <div className="chats-messages">
                {loadingThread ? (
                  <div className="chats-list-empty">Loading conversation...</div>
                ) : messagesWithDates.length === 0 ? (
                  <div className="chats-thread-empty">
                    <p>
                      {activeMeta.status === "awaiting_card_consent"
                        ? "Yeh conversation context card approval ke baad shuru hogi."
                        : "Abhi koi message nahi hai — neeche se calm hello bhejo."}
                    </p>
                  </div>
                ) : (
                  messagesWithDates.map((item) => {
                    if (item.type === "date") {
                      return (
                        <div key={item.key} className="chats-date-sep">
                          <span>{item.label}</span>
                        </div>
                      );
                    }
                    const { msg, isMine, isFirstInGroup } = item;
                    return (
                      <div
                        key={item.key}
                        className={`chats-bubble-row ${isMine ? "mine" : "theirs"} ${
                          isFirstInGroup ? "new-group" : ""
                        }`}
                      >
                        <div
                          className={`chats-bubble ${isMine ? "mine" : "theirs"} ${
                            isFirstInGroup ? "with-tail" : ""
                          } ${msg.retracted ? "retracted" : ""}`}
                        >
                          {!isMine && isFirstInGroup && (
                            <span className="chats-bubble-sender">
                              {formatAlias(msg.senderAlias || activeMeta.partner?.alias)}
                            </span>
                          )}
                          <div className="chats-bubble-body">
                            <span className="chats-bubble-text">{msg.text}</span>
                            <span className="chats-bubble-meta">
                              <span className="chats-bubble-time">
                                {formatBubbleTime(msg.createdAt)}
                              </span>
                              {isMine && !msg.retracted && (
                                <span className="chats-tick" aria-label="Sent">
                                  <DoubleTickIcon />
                                </span>
                              )}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}

                {aiReplying && (
                  <div className="chats-typing">
                    <span>Sahaj Companion</span>
                    <span className="chats-typing-dots" aria-hidden="true">
                      <i /><i /><i />
                    </span>
                  </div>
                )}
                {!isAiChat && partnerTyping && (
                  <div className="chats-typing">
                    <span>{formatAlias(activeMeta.partner?.alias)}</span>
                    <span className="chats-typing-dots" aria-hidden="true">
                      <i /><i /><i />
                    </span>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              {canSendNow ? (
                <>
                  {(activeMeta.status === "ended" ||
                    (isAiChat && activeMeta.status === "cancelled")) && (
                    <div className="chats-continue-strip">
                      Saved conversation — bina kisi time limit ke yahi se continue karo.
                    </div>
                  )}
                  <form className="chats-composer" onSubmit={handleSend}>
                    {sendHint && <div className="chats-send-hint">{sendHint}</div>}
                    <div className="chats-input-row">
                      <input
                        type="text"
                        className="chats-input"
                        maxLength={isAiChat ? 300 : 500}
                        placeholder={
                          isAiChat
                            ? "Type a message to Sahaj Companion..."
                            : "Type a message..."
                        }
                        value={draft}
                        onChange={handleDraftChange}
                      />
                      <button
                        type="submit"
                        className="chats-send-btn"
                        disabled={sending || !draft.trim()}
                        aria-label="Send message"
                      >
                        <SendIcon />
                      </button>
                    </div>
                  </form>
                </>
              ) : activeMeta.status === "awaiting_card_consent" ? (
                <div className="chats-footer-note">
                  <span>Waiting for context card approval before chatting.</span>
                  <Link to={activeMeta.role === "listener" ? "/listener" : "/home"}>
                    Go to {activeMeta.role === "listener" ? "Listener Hub" : "Home"} →
                  </Link>
                </div>
              ) : (
                <div className="chats-footer-note">
                  <span>This conversation was closed by safety moderation.</span>
                  <Link to="/home">Back Home →</Link>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {activeMeta && !isAiChat && (
        <ReviewModal
          open={reviewOpen}
          sessionId={activeMeta.id}
          partnerAlias={formatAlias(activeMeta.partner?.alias)}
          initialReview={myReview}
          onClose={() => setReviewOpen(false)}
          onSaved={(savedReview) => {
            setThreadMeta((prev) => (prev ? { ...prev, myReview: savedReview } : prev));
            void refreshChats();
          }}
        />
      )}

      <HelplineModal
        tier={amberData ? "amber" : redData ? "red" : null}
        message={amberData?.prompt || redData?.message}
        resources={redData?.resources}
        onAmberChoice={() => setAmberData(null)}
        onClose={() => {
          setRedData(null);
          setAmberData(null);
        }}
      />
    </div>
  );
}
