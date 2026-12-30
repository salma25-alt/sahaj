import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AvatarSvg from "../components/AvatarSvg.jsx";
import BreathingPebble from "../components/BreathingPebble.jsx";
import HelplineModal from "../components/HelplineModal.jsx";
import { useInbox } from "../context/InboxContext.jsx";
import { apiRequest } from "../services/api.js";
import "../styles/chats.css";

const DEFAULT_GREETING = {
  id: "warmup-greeting",
  role: "assistant",
  text: "Hi! Abhi koi peer listener live nahi tha, par tab tak main yahin hoon. Araam se likh sakte ho — koi jaldi nahi hai.",
  createdAt: new Date().toISOString(),
};

function formatBubbleTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDayLabel(iso) {
  const d = new Date(iso || Date.now());
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function WarmupPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const { refreshChats } = useInbox();
  const bottomRef = useRef(null);

  const [showCalm, setShowCalm] = useState(false);
  const [checks, setChecks] = useState({});
  const [messages, setMessages] = useState([DEFAULT_GREETING]);
  const [canSend, setCanSend] = useState(true);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [amberNote, setAmberNote] = useState("");
  const [redData, setRedData] = useState(null);

  useEffect(() => {
    let active = true;
    apiRequest(`/sessions/${sessionId}/messages`)
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res.messages) && res.messages.length > 0) {
          setMessages(
            res.messages.map((m) => ({
              id: m.id,
              role: m.senderType === "ai" || !m.senderId ? "assistant" : "user",
              text: m.text,
              createdAt: m.createdAt,
            }))
          );
        }
        if (res.session && typeof res.session.canSend === "boolean") {
          setCanSend(res.session.canSend);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [sessionId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  async function sendText(rawText) {
    const clean = rawText.trim();
    if (!clean || busy || !canSend) return;
    setError("");
    setAmberNote("");
    const tempId = `tmp-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const historyToSend = messages.slice(-6).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, { id: tempId, role: "user", text: clean, createdAt: nowIso }]);
    setInput("");
    setBusy(true);
    try {
      const res = await apiRequest(`/sessions/${sessionId}/warmup-message`, {
        method: "POST",
        body: { text: clean, history: historyToSend },
      });
      if (res.escalated) {
        setCanSend(false);
        setRedData(res);
        void refreshChats();
        return;
      }
      if (res.safetyTier === "amber") {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setInput(clean);
        setAmberNote(res.prompt || "Helpline 14416 is always open.");
        return;
      }
      setMessages((prev) => {
        let next = prev.filter((m) => m.id !== tempId);
        if (res.greetingMessage) {
          next = next.filter((m) => m.id !== "warmup-greeting");
          if (!next.some((m) => m.id === res.greetingMessage.id)) {
            next = [
              {
                id: res.greetingMessage.id,
                role: "assistant",
                text: res.greetingMessage.text,
                createdAt: res.greetingMessage.createdAt,
              },
              ...next,
            ];
          }
        }
        if (res.userMessage) {
          next = [
            ...next,
            {
              id: res.userMessage.id,
              role: "user",
              text: res.userMessage.text,
              createdAt: res.userMessage.createdAt,
            },
          ];
        } else {
          next = [...next, { id: `u-${Date.now()}`, role: "user", text: clean, createdAt: nowIso }];
        }
        if (res.aiMessage) {
          next = [
            ...next,
            {
              id: res.aiMessage.id,
              role: "assistant",
              text: res.aiMessage.text,
              createdAt: res.aiMessage.createdAt,
            },
          ];
        } else if (res.reply) {
          next = [
            ...next,
            { id: `a-${Date.now()}`, role: "assistant", text: res.reply, createdAt: new Date().toISOString() },
          ];
        }
        return next;
      });
      void refreshChats();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInput(clean);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const timeline = useMemo(() => {
    const items = [];
    let lastDay = "";
    let prevRole = "";
    for (const msg of messages) {
      const day = formatDayLabel(msg.createdAt);
      const isNewDay = day !== lastDay;
      if (isNewDay) {
        items.push({ type: "date", key: `d-${day}-${msg.id}`, label: day });
        lastDay = day;
        prevRole = "";
      }
      items.push({
        type: "msg",
        key: msg.id,
        msg,
        isMine: msg.role === "user",
        isFirstInGroup: isNewDay || msg.role !== prevRole,
      });
      prevRole = msg.role;
    }
    return items;
  }, [messages]);

  return (
    <div className="wa-solo-page">
      {error && <div className="alert alert-error">{error}</div>}
      {amberNote && <div className="alert alert-amber">{amberNote} (Tele-MANAS: 14416)</div>}

      <div className="wa-solo-shell">
        <header className="chats-thread-head">
          <div className="chats-thread-id">
            <button
              type="button"
              className="chats-back-btn"
              onClick={() => navigate("/home")}
              title="Back to listeners list / Home"
              aria-label="Back to Home"
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
            </button>
            <div className="chats-head-avatar">
              <AvatarSvg avatarId="soft_cloud" size={38} />
              <span className="chats-online-dot" aria-hidden="true" />
            </div>
            <div className="chats-thread-copy">
              <div className="chats-thread-title-row">
                <strong>Sahaj Companion</strong>
                <span className="chats-status-pill ai">AI</span>
              </div>
              <span>online · saved in your Chats</span>
            </div>
          </div>

          <div className="chats-head-actions">
            <button
              type="button"
              className="chats-review-btn"
              onClick={() => setShowCalm((v) => !v)}
            >
              {showCalm ? "Hide Tools" : "Breathing"}
            </button>
            <Link to={`/chats?open=${sessionId}`} className="chats-full-link">
              All Chats
            </Link>
          </div>
        </header>

        {showCalm && (
          <div className="wa-calm-drawer">
            <BreathingPebble />
            <div>
              <strong style={{ fontSize: "0.84rem" }}>Quick Grounding</strong>
              <div className="growth-list" style={{ marginTop: 8 }}>
                {["Notice 3 calm objects around you", "Drop your shoulders gently", "Take one slow sip of water"].map((item, idx) => (
                  <label key={item} className={`growth-step ${checks[idx] ? "done" : ""}`}>
                    <input type="checkbox" checked={Boolean(checks[idx])} onChange={() => setChecks((p) => ({ ...p, [idx]: !p[idx] }))} />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="chats-messages">
          {timeline.map((item) => {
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
                  }`}
                >
                  {!isMine && isFirstInGroup && (
                    <span className="chats-bubble-sender">Sahaj Companion</span>
                  )}
                  <div className="chats-bubble-body">
                    <span className="chats-bubble-text">{msg.text}</span>
                    <span className="chats-bubble-meta">
                      <span className="chats-bubble-time">
                        {formatBubbleTime(msg.createdAt)}
                      </span>
                      {isMine && (
                        <span className="chats-tick" aria-label="Sent">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M2 12l5 5L18 6" />
                            <path d="M8 12l5 5 9-9" />
                          </svg>
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          {busy && (
            <div className="chats-typing">
              <span>Sahaj Companion</span>
              <span className="chats-typing-dots" aria-hidden="true">
                <i /><i /><i />
              </span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {canSend ? (
          <form
            className="chats-composer"
            onSubmit={(e) => {
              e.preventDefault();
              void sendText(input);
            }}
          >
            <div className="chats-input-row">
              <input
                className="chats-input"
                maxLength={300}
                placeholder="Type a message to Sahaj Companion..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button
                type="submit"
                className="chats-send-btn"
                disabled={busy || !input.trim()}
                aria-label="Send message"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M22 2 11 13" />
                  <path d="M22 2 15 22l-4-9-9-4 20-7z" />
                </svg>
              </button>
            </div>
          </form>
        ) : (
          <div className="chats-footer-note">
            <span>This conversation was closed by safety moderation.</span>
            <Link to="/home">Back Home →</Link>
          </div>
        )}
      </div>

      <HelplineModal
        tier={redData ? "red" : null}
        message={redData?.message}
        resources={redData?.resources}
        onClose={() => navigate("/home")}
      />
    </div>
  );
}
