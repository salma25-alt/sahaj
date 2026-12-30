import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import HelplineModal from "../components/HelplineModal.jsx";
import { apiRequest } from "../services/api.js";

export default function WarmupPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const bottomRef = useRef(null);

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Abhi koi peer listener free nahi tha, par tab tak main yahin hoon. Jo mann mein hai araam se likh sakte ho.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [amberNote, setAmberNote] = useState("");
  const [redData, setRedData] = useState(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend(e) {
    e.preventDefault();
    const clean = input.trim();
    if (!clean || busy) return;

    setError("");
    setAmberNote("");
    const historyToSend = messages.slice(-4);
    setMessages((prev) => [...prev, { role: "user", text: clean }]);
    setInput("");
    setBusy(true);

    try {
      const res = await apiRequest(`/sessions/${sessionId}/warmup-message`, {
        method: "POST",
        body: { text: clean, history: historyToSend },
      });

      if (res.escalated) {
        setRedData(res);
        return;
      }
      if (res.safetyTier === "amber") {
        setAmberNote(res.prompt || "Helpline 14416 is always available.");
        return;
      }
      if (res.reply) {
        setMessages((prev) => [...prev, { role: "assistant", text: res.reply }]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    try {
      await apiRequest(`/sessions/${sessionId}/cancel`, { method: "POST" });
    } catch {
      // Proceed back home
    } finally {
      setBusy(false);
      navigate("/home");
    }
  }

  return (
    <div className="chat-shell">
      <div className="chat-header">
        <div>
          <strong style={{ color: "var(--primary)" }}>AI Warm-Up Buddy</strong>
          <div className="muted" style={{ fontSize: "0.82rem" }}>
            Temporary calm space while no peer listener is live (non-clinical)
          </div>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={handleCancel} disabled={busy}>
          Back & Retry Match
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {amberNote && <div className="alert alert-amber">{amberNote} (Tele-MANAS: 14416)</div>}

      <div className="messages-box">
        {messages.map((msg, idx) => (
          <div key={idx} className={`msg-row ${msg.role === "user" ? "mine" : "partner"}`}>
            <span className="msg-meta">{msg.role === "user" ? "You" : "AI Buddy"}</span>
            <div className="msg-bubble">{msg.text}</div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <form className="composer-form" onSubmit={handleSend}>
        <input
          className="input"
          maxLength={300}
          placeholder="Write gently in Hinglish or English..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={busy || !input.trim()}>
          {busy ? "..." : "Send"}
        </button>
      </form>

      <HelplineModal
        tier={redData ? "red" : null}
        message={redData?.message}
        resources={redData?.resources}
        onClose={() => navigate("/home")}
      />
    </div>
  );
}
