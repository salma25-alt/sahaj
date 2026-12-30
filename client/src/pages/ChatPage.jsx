import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import HelplineModal from "../components/HelplineModal.jsx";
import { REPORT_REASONS, TOPIC_LABEL_MAP } from "../constants/domain.js";
import { useAuth } from "../context/AuthContext.jsx";
import { apiRequest } from "../services/api.js";
import { createChatSocket } from "../services/socket.js";

function formatRemaining(expiresAt, nowMs) {
  if (!expiresAt) return "--:--";
  const diffSec = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000));
  const mins = String(Math.floor(diffSec / 60)).padStart(2, "0");
  const secs = String(diffSec % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export default function ChatPage() {
  const { sessionId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const socketRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const bottomRef = useRef(null);

  const [role, setRole] = useState("seeker");
  const [card, setCard] = useState(null);
  const [messages, setMessages] = useState([]);
  const [expiresAt, setExpiresAt] = useState(null);
  const [extendedOnce, setExtendedOnce] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  const [input, setInput] = useState("");
  const [hint, setHint] = useState("");
  const [notice, setNotice] = useState("");
  const [amberNote, setAmberNote] = useState("");
  const [partnerTyping, setPartnerTyping] = useState("");
  const [icebreakerReady, setIcebreakerReady] = useState(false);
  const [showExtensionBtn, setShowExtensionBtn] = useState(false);
  const [extensionWaiting, setExtensionWaiting] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("unsolicited_advice");
  const [endedData, setEndedData] = useState(null);
  const [dbCount, setDbCount] = useState(null);
  const [redData, setRedData] = useState(null);

  const [stressAfter, setStressAfter] = useState(2);
  const [feedbackResult, setFeedbackResult] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, partnerTyping]);

  useEffect(() => {
    const socket = createChatSocket();
    socketRef.current = socket;

    const loadDbProof = () => {
      apiRequest(`/sessions/${sessionId}/messages/count`)
        .then((res) => setDbCount(res.rawMessagesInDb))
        .catch(() => {});
    };

    socket.on("connect", () => {
      socket.emit("session:join", { sessionId }, async (ack) => {
        if (!ack?.ok) {
          try {
            const { session } = await apiRequest(`/sessions/${sessionId}`);
            setRole(session.role);
            setCard(session.sharedContextCard);
            if (session.status === "ended") {
              setEndedData({
                groundingMessage:
                  "Aaj khul kar baat karne ke liye shukriya — ek minute pause lo, gehri saans lo, ya paani piyo.",
                wipedCount: 0,
              });
              loadDbProof();
              return;
            }
          } catch {
            // Fall through to error notice
          }
          setHint(ack?.error || "Unable to join active chat.");
          return;
        }
        setRole(ack.role);
        setCard(ack.sharedContextCard);
        setExpiresAt(ack.expiresAt);
        setExtendedOnce(Boolean(ack.extendedOnce));
        setMessages(ack.messages || []);
      });
    });

    socket.on("chat:message", (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      setIcebreakerReady(false);
    });

    socket.on("chat:message_retracted", ({ messageIds }) => {
      const idSet = new Set(messageIds || []);
      setMessages((prev) =>
        prev.map((m) =>
          idSet.has(m.id)
            ? { ...m, retracted: true, text: "[Message removed by safety check]" }
            : m
        )
      );
      setNotice("A message was retracted by our background safety check.");
    });

    socket.on("partner:typing", ({ alias, isTyping }) => {
      setPartnerTyping(isTyping ? `${alias} is typing` : "");
    });

    socket.on("chat:icebreaker_available", () => setIcebreakerReady(true));

    socket.on("chat:icebreaker", ({ prompt }) => {
      setIcebreakerReady(false);
      setMessages((prev) => [
        ...prev,
        { id: `ice-${Date.now()}`, system: true, text: `Icebreaker: ${prompt}` },
      ]);
    });

    socket.on("session:soft_warning", ({ message }) => {
      setNotice(message);
    });

    socket.on("session:extension_offer", ({ message }) => {
      setNotice(message);
      setShowExtensionBtn(true);
    });

    socket.on("session:extension_requested", ({ message }) => {
      setNotice(message);
      setShowExtensionBtn(true);
    });

    socket.on("session:extended", ({ expiresAt: nextExpiry }) => {
      setExpiresAt(nextExpiry);
      setExtendedOnce(true);
      setShowExtensionBtn(false);
      setExtensionWaiting(false);
      setNotice("+10 minutes added — mutual agreement confirmed.");
    });

    socket.on("safety:amber", ({ prompt }) => {
      setAmberNote(`${prompt} (Tele-MANAS: 14416)`);
    });

    socket.on("safety:escalated", (payload) => {
      setRedData(payload);
      setEndedData({
        groundingMessage: payload.message,
        wipedCount: payload.wipedCount ?? 0,
      });
      loadDbProof();
    });

    socket.on("session:ended", (payload) => {
      setEndedData(payload);
      loadDbProof();
    });

    return () => {
      clearTimeout(typingTimeoutRef.current);
      socket.disconnect();
    };
  }, [sessionId]);

  function handleTypingChange(val) {
    setInput(val);
    socketRef.current?.emit("chat:typing", { sessionId, isTyping: Boolean(val) });
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socketRef.current?.emit("chat:typing", { sessionId, isTyping: false });
    }, 1200);
  }

  function handleSend(e) {
    e.preventDefault();
    const clean = input.trim();
    if (!clean || !socketRef.current) return;
    setHint("");
    socketRef.current.emit("chat:message", { sessionId, text: clean }, (ack) => {
      if (ack?.blocked) {
        setHint(ack.userHint || "Message blocked for safety.");
        return;
      }
      if (ack?.ok) {
        setInput("");
        socketRef.current?.emit("chat:typing", { sessionId, isTyping: false });
      }
    });
  }

  function requestIcebreaker() {
    socketRef.current?.emit("chat:request_icebreaker", { sessionId }, () => {
      setIcebreakerReady(false);
    });
  }

  function requestExtension() {
    socketRef.current?.emit("session:request_extension", { sessionId }, (ack) => {
      if (ack?.waitingForPartner) {
        setExtensionWaiting(true);
        setNotice("Waiting for partner to confirm +10 min.");
      } else if (!ack?.ok && ack?.error) {
        setHint(ack.error);
      }
    });
  }

  function endSession() {
    setBusy(true);
    socketRef.current?.emit("session:end", { sessionId }, (ack) => {
      setBusy(false);
      if (ack?.ok) {
        setEndedData(ack);
        apiRequest(`/sessions/${sessionId}/messages/count`)
          .then((res) => setDbCount(res.rawMessagesInDb))
          .catch(() => {});
      }
    });
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest(`/sessions/${sessionId}/report`, {
        method: "POST",
        body: { reasonCode: reportReason, switchNow: true },
      });
      setReportOpen(false);
      if (res.endResult) {
        setEndedData(res.endResult);
      }
      apiRequest(`/sessions/${sessionId}/messages/count`)
        .then((c) => setDbCount(c.rawMessagesInDb))
        .catch(() => {});
    } catch (err) {
      setHint(err.message);
      setReportOpen(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleFeedback(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest(`/sessions/${sessionId}/feedback`, {
        method: "POST",
        body: { stressAfter },
      });
      setFeedbackResult(res);
    } catch (err) {
      setHint(err.message);
    } finally {
      setBusy(false);
    }
  }

  const remainingMs = expiresAt ? new Date(expiresAt).getTime() - nowMs : 999999;

  if (endedData) {
    return (
      <div className="home-grid">
        <div className="card">
          <h2 style={{ marginTop: 0, color: "var(--primary)" }}>Session Ended & Wiped</h2>
          <p>{endedData.groundingMessage}</p>
          <div className="alert alert-success">
            Ephemeral Privacy Proof: <strong>{dbCount !== null ? dbCount : 0}</strong> raw messages remain in DB
            {typeof endedData.wipedCount === "number" ? ` (${endedData.wipedCount} wiped on close).` : "."}
          </div>

          {role === "seeker" && !feedbackResult && (
            <form className="form-grid" onSubmit={handleFeedback}>
              <div>
                <label className="field-label">Ab stress level kitna hai? ({stressAfter}/5)</label>
                <div className="stress-scale">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      className={`stress-btn ${stressAfter === num ? "selected" : ""}`}
                      onClick={() => setStressAfter(num)}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Save Quick Check-Out
              </button>
            </form>
          )}

          {feedbackResult && (
            <div className="context-card-box">
              <strong>Distress Delta: </strong>
              {feedbackResult.stressBefore} → {feedbackResult.stressAfter} (change: {feedbackResult.stressDelta >= 0 ? `-${feedbackResult.stressDelta}` : `+${Math.abs(feedbackResult.stressDelta)}`})
              {feedbackResult.softListenerNudge && (
                <p className="muted" style={{ marginBottom: 0 }}>{feedbackResult.softListenerNudge}</p>
              )}
            </div>
          )}

          <div className="action-row">
            <button type="button" className="btn btn-soft" onClick={() => navigate(role === "listener" ? "/listener" : "/home")}>
              {role === "listener" ? "Back to Listener Hub" : "Back to Check-In"}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => navigate("/metrics")}>
              View Impact Metrics
            </button>
          </div>
        </div>

        <HelplineModal
          tier={redData ? "red" : null}
          message={redData?.message}
          resources={redData?.resources}
          onClose={() => setRedData(null)}
        />
      </div>
    );
  }

  return (
    <div className="chat-shell">
      <div className="chat-header">
        <div>
          <strong style={{ color: "var(--primary)" }}>
            Anonymous Peer Chat ({role})
          </strong>
          {card && (
            <div className="tag-row" style={{ marginTop: 6, marginBottom: 0 }}>
              {card.topic && <span className="meta-tag">{TOPIC_LABEL_MAP[card.topic] || card.topic}</span>}
              {card.intent && <span className="meta-tag">{card.intent}</span>}
              {card.language && <span className="meta-tag">{card.language}</span>}
              {card.safeSummary && <span className="muted">{card.safeSummary}</span>}
            </div>
          )}
        </div>

        <div className="action-row" style={{ marginTop: 0 }}>
          <span className={`timer-pill ${remainingMs < 5 * 60 * 1000 ? "low" : ""}`}>
            {formatRemaining(expiresAt, nowMs)}
          </span>
          {!extendedOnce && (showExtensionBtn || remainingMs < 5 * 60 * 1000) && (
            <button
              type="button"
              className="btn btn-soft btn-sm"
              disabled={extensionWaiting}
              onClick={requestExtension}
            >
              {extensionWaiting ? "Waiting..." : "+10 min?"}
            </button>
          )}
          {role === "seeker" && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setReportOpen(true)}>
              Report / Switch
            </button>
          )}
          <button type="button" className="btn btn-danger btn-sm" onClick={endSession} disabled={busy}>
            End & Wipe
          </button>
        </div>
      </div>

      {notice && <div className="alert alert-success">{notice}</div>}
      {amberNote && <div className="alert alert-amber">{amberNote}</div>}
      {hint && <div className="alert alert-error">{hint}</div>}

      <div className="messages-box">
        {messages.map((msg) => {
          if (msg.system) {
            return (
              <div key={msg.id} className="msg-row system">
                <div className="msg-bubble">{msg.text}</div>
              </div>
            );
          }
          const isMine = msg.senderAlias === user?.anonymousAlias;
          return (
            <div key={msg.id} className={`msg-row ${isMine ? "mine" : "partner"}`}>
              <span className="msg-meta">{isMine ? "You" : msg.senderAlias}</span>
              <div className={`msg-bubble ${msg.retracted ? "retracted" : ""}`}>
                {msg.text}
              </div>
            </div>
          );
        })}

        {partnerTyping && (
          <div className="typing-indicator">
            <span>{partnerTyping}</span>
            <span className="dot" />
            <span className="dot" />
            <span className="dot" />
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="action-row" style={{ marginTop: 0, justifyContent: "space-between", alignItems: "center" }}>
        <button type="button" className="btn btn-soft btn-sm" onClick={requestIcebreaker}>
          {icebreakerReady ? "Icebreaker chahiye? (Tap)" : "Need an icebreaker?"}
        </button>
        <span className="muted" style={{ fontSize: "0.78rem" }}>
          PII / phone numbers / socials are blocked automatically
        </span>
      </div>

      <form className="composer-form" onSubmit={handleSend}>
        <input
          className="input"
          maxLength={500}
          placeholder="Type respectfully in Hinglish or English..."
          value={input}
          onChange={(e) => handleTypingChange(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={!input.trim()}>
          Send
        </button>
      </form>

      {reportOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-card form-grid" onSubmit={handleReportSubmit}>
            <h3 style={{ margin: 0, color: "var(--primary)" }}>Report & Switch Listener</h3>
            <p className="muted" style={{ margin: 0 }}>
              This ends & wipes this chat immediately and safely logs the concern.
            </p>
            <select
              className="select"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
            >
              {REPORT_REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
            <div className="action-row" style={{ marginTop: 0 }}>
              <button type="submit" className="btn btn-danger" disabled={busy}>
                Report & End Chat
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setReportOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
