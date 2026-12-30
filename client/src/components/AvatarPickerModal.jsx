import { useState } from "react";
import { AVATAR_PRESETS } from "../constants/avatars.js";
import AvatarSvg from "./AvatarSvg.jsx";

export default function AvatarPickerModal({ currentId, onSelect, onClose }) {
  const [draft, setDraft] = useState(currentId);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card" style={{ maxWidth: 540 }}>
        <span className="section-tag">Anonymous Avatars</span>
        <h2 style={{ margin: "0 0 4px", fontSize: "1.3rem" }}>Choose your calm avatar</h2>
        <p className="muted" style={{ margin: "0 0 14px", fontSize: "0.84rem" }}>
          Real photo uploads are disabled to protect your privacy and anonymity. Pick any illustrated preset below.
        </p>

        <div className="avatar-picker-grid">
          {AVATAR_PRESETS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`avatar-tile ${draft === item.id ? "selected" : ""}`}
              onClick={() => setDraft(item.id)}
            >
              <AvatarSvg avatarId={item.id} size={50} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <div className="action-row" style={{ marginTop: 18, justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              onSelect(draft);
              onClose();
            }}
          >
            Use Selected Avatar
          </button>
        </div>
      </div>
    </div>
  );
}
