import { useState } from "react";
import { INTENTS, TOPIC_LABEL_MAP } from "../constants/domain.js";

export default function ContextCardPreview({
  session,
  busy,
  onDecide,
}) {
  const card = session.draftContextCard || {};
  const [editing, setEditing] = useState(false);
  const [summary, setSummary] = useState(card.safeSummary || "");
  const [intent, setIntent] = useState(card.intent || "vent");

  return (
    <div className="card">
      <h2 style={{ marginTop: 0, color: "var(--primary)" }}>
        Match Found — {session.partnerAlias}
      </h2>
      <p className="muted" style={{ marginTop: 0 }}>
        Tier {session.matchTier} match. Choose what {session.partnerAlias} sees before chat starts.
      </p>

      <div className="context-card-box">
        <div className="tag-row">
          <span className="meta-tag">{TOPIC_LABEL_MAP[card.topic] || card.topic}</span>
          <span className="meta-tag">{card.emotion}</span>
          <span className="meta-tag">{card.language}</span>
          <span className="meta-tag">Intent: {card.intent}</span>
          <span className="meta-tag">Intensity {card.intensity}/3</span>
        </div>
        {!editing ? (
          <p style={{ margin: 0 }}>{card.safeSummary || "No summary text."}</p>
        ) : (
          <div className="form-grid" style={{ marginTop: 10 }}>
            <div>
              <label className="field-label">Edit 1-line summary (no phone/socials)</label>
              <input
                className="input"
                maxLength={140}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
              />
            </div>
            <div>
              <label className="field-label">What do you need?</label>
              <select
                className="select"
                value={intent}
                onChange={(e) => setIntent(e.target.value)}
              >
                {INTENTS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      <div className="action-row">
        {!editing ? (
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() => onDecide({ action: "share" })}
            >
              Share Card & Start Chat
            </button>
            <button
              type="button"
              className="btn btn-soft"
              disabled={busy}
              onClick={() => setEditing(true)}
            >
              Edit Before Sharing
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => onDecide({ action: "fresh_start" })}
            >
              Fresh Start (Hide Summary)
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !summary.trim()}
              onClick={() =>
                onDecide({
                  action: "edit",
                  editedSummary: summary.trim(),
                  editedIntent: intent,
                })
              }
            >
              Save Edited Card & Start
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => setEditing(false)}
            >
              Cancel Edit
            </button>
          </>
        )}
      </div>
    </div>
  );
}
