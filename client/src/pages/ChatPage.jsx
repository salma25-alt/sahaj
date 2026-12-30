import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AvatarSvg from "../components/AvatarSvg.jsx";
import BreathingPebble from "../components/BreathingPebble.jsx";
import HelplineModal from "../components/HelplineModal.jsx";
import ReviewModal from "../components/ReviewModal.jsx";
import { REPORT_REASONS, TOPIC_LABEL_MAP } from "../constants/domain.js";
import { useAuth } from "../context/AuthContext.jsx";
import { apiRequest } from "../services/api.js";
import { createChatSocket } from "../services/socket.js";

function formatAlias(raw) {
  const s = String(raw || "Peer").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "Peer";
}

export default function ChatPage() {
  const { sessionId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const myId = user?.id || user?._id || "";

  const socketRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const bottomRef = useRef(null);

  const [role, setRole] = useState("seeker");
  const [partner, setPartner] = useState(null);
  const [card, setCard] = useState(null);
  const [messages, setMessages] = useState([]);
  const [myReview, setMyReview] = useState(null);
  const [showCalm, setShowCalm] = useState(false);

  const [input, setInput] = useState("");
  const [hint, setHint] = useState("");
  const [notice, setNotice] = useState("");
  const [amberNote, setAmberNote] = useState("");
  const [partnerTyping, setPartnerTyping] = useState("");
  const [icebreakerReady, setIcebreakerReady] = useState(false);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("unsolicited_advice");
  const [pausedData, setPausedData] = useState(null);
  const [redData, setRedData] = useState(null);

  const [stressAfter, setStressAfter] = useState(2);
  const [feedbackResult, setFeedbackResult] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, partnerTyping]);

  useEffect(() => {
    apiRequest(`/sessions/${sessionId}/review`)
      .then((res) => setMyReview(res.review || null))
      .catch(() => {});

    apiRequest(`/sessions/${sessionId}/messages`)
      .then((res) => {
        if (res.session?.partner) setPartner(res.session.partner);
        if (res.session?.role) setRole(res.session.role);
        if (res.session?.sharedContextCard) setCard(res.session.sharedContextCard);
        if (res.session?.myReview) setMyReview(res.session.myReview);
        if (Array.isArray(res.messages)) setMessages(res.messages);
      })
      .catch(() => {});
  }, [sessionId]);

  useEffect(() => {
    const socket = createChatSocket();
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("session:join", { sessionId }, (ack) => {
        if (!ack?.ok) {
          setHint(ack?.error || "Unable to open chat.");
          return;
        }
        setRole(ack.role);
        if (ack.partner) setPartner(ack.partner);
        setCard(ack.sharedContextCard);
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
          idSet.has(m.id) ? { ...m, retracted: true, text: "[Message removed for safety]" } : m
        )
      );
      setNotice("A message was removed by the safety check.");
    });
    socket.on("partner:typing", ({ alias, isTyping }) =>
      setPartnerTyping(isTyping ? `${alias} is typing` : "")
    );
    socket.on("chat:icebreaker_available", () => setIcebreakerReady(true));
    socket.on("chat:icebreaker", ({ prompt }) => {
      setIcebreakerReady(false);
      setMessages((prev) => [
        ...prev,
        { id: `ice-${Date.now()}`, system: true, text: `Gentle prompt: ${prompt}` },
      ]);
    });
    socket.on("safety:amber", ({ prompt }) => setAmberNote(`${prompt} (Tele-MANAS: 14416)`));
    socket.on("safety:escalated", (payload) => {
      setRedData(payload);
      setPausedData({ groundingMessage: payload.message });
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
        setHint(ack.userHint || "Blocked for your privacy.");
        return;
      }
      if (!ack?.ok && ack?.error) {
        setHint(ack.error);
        return;
      }
      if (ack?.ok) {
        setInput("");
        socketRef.current?.emit("chat:typing", { sessionId, isTyping: false });
      }
    });
  }

  function requestIcebreaker() {
    socketRef.current?.emit("chat:request_icebreaker", { sessionId }, () =>
      setIcebreakerReady(false)
    );
  }

  function pauseSession() {
    setBusy(true);
    socketRef.current?.emit("session:end", { sessionId }, (ack) => {
      setBusy(false);
      if (ack?.ok) {
        setPausedData(ack);
      }
    });
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest(`/sessions/${sessionId}/report`, {
        method: "POST",
        body: { reasonCode: reportReason, switchNow: false },
      });
      setReportOpen(false);
      setNotice("Report logged for safety moderation.");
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

  const partnerName = formatAlias(partner?.alias || (role === "seeker" ? "Peer Listener" : "Fellow Student"));

  if (pausedData) {
    return (
      <div className="messenger-wrap">
        <div className="pulse-banner">
          <div>
            <span className="section-tag">Saved in Your Chats</span>
            <h1>Take a gentle breath</h1>
            <p className="muted" style={{ margin: 0 }}>
              {pausedData.groundingMessage} Poori chat history safe hai — aap jab chaaho tab Chats se continue kar sakte ho.
            </p>
          </div>
        </div>

        <div className="card">
          {role === "seeker" && !feedbackResult && (
            <form className="form-grid" onSubmit={handleFeedback} style={{ marginBottom: 16 }}>
              <label className="field-label">
                How are you feeling after talking? ({stressAfter}/5)
              </label>
              <div className="mood-row">
                {["😌", "🙂", "😕", "😣", "😫"].map((emoji, idx) => (
                  <button
                    key={emoji}
                    type="button"
                    className={`mood-btn ${stressAfter === idx + 1 ? "selected" : ""}`}
                    onClick={() => setStressAfter(idx + 1)}
                  >
                    <span className="mood-emoji">{emoji}</span>
                    <span className="mood-label">{idx + 1}/5</span>
                  </button>
                ))}
              </div>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                Save Mood Check-Out
              </button>
            </form>
          )}
          {feedbackResult && (
            <div className="alert alert-success" style={{ marginBottom: 14 }}>
              Mood check-out saved: {feedbackResult.stressBefore} → {feedbackResult.stressAfter}
            </div>
          )}

          <div className="action-row" style={{ flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary" onClick={() => setReviewOpen(true)}>
              ★ {myReview ? "Edit Your Review" : `Review ${partnerName}`}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => navigate(`/chats?open=${sessionId}`)}>
              Continue This Chat
            </button>
            {partner?.id && (
              <Link to={`/peer/${partner.id}`} className="btn btn-outline">
                View {partnerName}
              </Link>
            )}
          </div>
        </div>

        <ReviewModal
          open={reviewOpen}
          sessionId={sessionId}
          partnerAlias={partnerName}
          initialReview={myReview}
          onClose={() => setReviewOpen(false)}
          onSaved={(rev) => setMyReview(rev)}
        />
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
    <div className="messenger-wrap">
      {notice && <div className="alert alert-success">{notice}</div>}
      {amberNote && <div className="alert alert-amber">{amberNote}</div>}
      {hint && <div className="alert alert-error">{hint}</div>}

      <div className="messenger-card">
        <div className="messenger-head">
          <div className="peer-meta">
            {partner?.id ? (
              <Link
                to={`/peer/${partner.id}`}
                style={{ display: "inline-flex", alignItems: "center", gap: 10, color: "inherit", textDecoration: "none" }}
                title="View profile & reviews"
              >
                <AvatarSvg avatarId={partner.avatarId} size={40} />
                <div>
                  <strong>{partnerName}</strong>
                  <small>● Saved · No time limit · View profile</small>
                </div>
              </Link>
            ) : (
              <>
                <span className="avatar-circle md soft">{role === "seeker" ? "L" : "P"}</span>
                <div>
                  <strong>{partnerName}</strong>
                  <small>● Anonymous room · No time limit</small>
                </div>
              </>
            )}
          </div>

          <div className="action-row" style={{ flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => setReviewOpen(true)}
            >
              ★ {myReview ? `${myReview.rating}/5 Edit` : "Review"}
            </button>
            <button type="button" className="btn btn-soft btn-sm" onClick={() => setShowCalm((v) => !v)}>
              {showCalm ? "Hide Tools" : "Calm Tools"}
            </button>
            <Link to={`/chats?open=${sessionId}`} className="btn btn-outline btn-sm">
              Inbox
            </Link>
            <button type="button" className="btn btn-danger btn-sm" onClick={pauseSession} disabled={busy}>
              Save &amp; Pause
            </button>
          </div>
        </div>

        {showCalm && (
          <div className="calm-drawer">
            <BreathingPebble />
            <div className="calm-widget">
              <strong style={{ fontSize: "0.84rem" }}>Shared Context</strong>
              {card ? (
                <>
                  <div className="tag-row">
                    {card.topic && <span className="meta-tag">{TOPIC_LABEL_MAP[card.topic] || card.topic}</span>}
                    {card.intent && <span className="meta-tag">{card.intent}</span>}
                  </div>
                  <p className="muted" style={{ margin: "4px 0 10px", fontSize: "0.82rem" }}>
                    {card.safeSummary || "Started fresh — no summary shared."}
                  </p>
                </>
              ) : (
                <p className="muted" style={{ fontSize: "0.82rem" }}>Fresh anonymous room.</p>
              )}
              {role === "seeker" && (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setReportOpen(true)}>
                  Report Peer
                </button>
              )}
            </div>
          </div>
        )}

        <div className="messages-box">
          {messages.map((msg) => {
            if (msg.system) {
              return <div key={msg.id} className="msg-row system"><div className="msg-bubble">{msg.text}</div></div>;
            }
            const isMine = msg.senderId
              ? msg.senderId === myId
              : msg.senderAlias === user?.anonymousAlias;
            return (
              <div key={msg.id} className={`msg-row ${isMine ? "mine" : "partner"}`}>
                <span className="msg-meta">{isMine ? "You" : msg.senderAlias}</span>
                <div className={`msg-bubble ${msg.retracted ? "retracted" : ""}`}>{msg.text}</div>
              </div>
            );
          })}
          {partnerTyping && (
            <div className="typing-indicator">
              <span>{partnerTyping}</span><span className="dot" /><span className="dot" /><span className="dot" />
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form className="composer-bar" onSubmit={handleSend}>
          <button
            type="button"
            className={`btn btn-sm ${icebreakerReady ? "btn-primary" : "btn-soft"}`}
            title="Suggest a gentle icebreaker"
            onClick={requestIcebreaker}
          >
            💡
          </button>
          <input
            className="input"
            maxLength={500}
            placeholder="Write gently (no phone numbers or socials)..."
            value={input}
            onChange={(e) => handleTypingChange(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={!input.trim()}>
            Send
          </button>
        </form>
      </div>

      <ReviewModal
        open={reviewOpen}
        sessionId={sessionId}
        partnerAlias={partnerName}
        initialReview={myReview}
        onClose={() => setReviewOpen(false)}
        onSaved={(rev) => setMyReview(rev)}
      />

      {reportOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-card form-grid" onSubmit={handleReportSubmit}>
            <h3 style={{ margin: 0 }}>Report Peer</h3>
            <p className="muted" style={{ margin: 0 }}>
              Logs this concern for safety moderation while keeping your chat history intact.
            </p>
            <select className="select" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
              {REPORT_REASONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <div className="action-row">
              <button type="submit" className="btn btn-danger" disabled={busy}>Submit Report</button>
              <button type="button" className="btn btn-outline" onClick={() => setReportOpen(false)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
