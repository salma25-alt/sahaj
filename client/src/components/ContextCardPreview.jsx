import { useState } from "react";
import { INTENTS, TOPIC_LABEL_MAP } from "../constants/domain.js";

export default function ContextCardPreview({ session, busy, onDecide }) {
  const card = session.draftContextCard || {};
  const [editing, setEditing] = useState(false);
  const [summary, setSummary] = useState(card.safeSummary || "");
  const [intent, setIntent] = useState(card.intent || "vent");

  return (
    <div className="card">
      <span className="section-tag">Match Ready · Step before chat</span>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
        <span className="avatar-circle md soft">{(session.partnerAlias || "P").charAt(0).toUpperCase()}</span>
        <div>
          <h2 style={{ margin: 0, fontSize: "1.3rem" }}>{session.partnerAlias} is ready to listen</h2>
          <span className="muted" style={{ fontSize: "0.82rem" }}>
            Tier {session.matchTier} match · Choose what they see before entering the room
          </span>
        </div>
      </div>

      <div className="consent-split">
        <div className="consent-box">
          <strong style={{ fontSize: "0.78rem", color: "var(--primary)", textTransform: "uppercase" }}>
            Visible to listener
          </strong>
          <div className="tag-row">
            <span className="meta-tag">{TOPIC_LABEL_MAP[card.topic] || card.topic}</span>
            <span className="meta-tag">{card.emotion}</span>
            <span className="meta-tag">{card.language}</span>
            <span className="meta-tag">Intent: {editing ? intent : card.intent}</span>
          </div>
          {!editing ? (
            <p style={{ margin: 0, fontSize: "0.9rem" }}>{card.safeSummary || "No summary text."}</p>
          ) : (
            <div className="form-grid" style={{ marginTop: 8 }}>
              <input
                className="input"
                maxLength={140}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
              <select className="select" value={intent} onChange={(e) => setIntent(e.target.value)}>
                {INTENTS.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="consent-box private">
          <strong style={{ fontSize: "0.78rem", color: "var(--text-soft)", textTransform: "uppercase" }}>
            Always hidden
          </strong>
          <ul className="private-list">
            <li>Your college email (hashed)</li>
            <li>Your stress score ({session.stressBefore}/5)</li>
            <li>Your original intake line</li>
            <li>Chat history (wiped on close)</li>
          </ul>
        </div>
      </div>

      <div className="action-row">
        {!editing ? (
          <>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onDecide({ action: "share" })}>
              Enter Chat Room
            </button>
            <button type="button" className="btn btn-soft" disabled={busy} onClick={() => setEditing(true)}>
              Edit 1-Liner
            </button>
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => onDecide({ action: "fresh_start" })}>
              Start Fresh (No Card)
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !summary.trim()}
              onClick={() => onDecide({ action: "edit", editedSummary: summary.trim(), editedIntent: intent })}
            >
              Save &amp; Enter Chat
            </button>
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setEditing(false)}>
              Cancel
            </button>
          </>
        )}
      </div>
    </div>
  );
}
