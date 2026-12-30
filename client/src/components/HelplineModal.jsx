import { HELPLINE_DEFAULTS } from "../constants/domain.js";

export default function HelplineModal({
  tier,
  message,
  resources,
  amberOptions,
  busy,
  onAmberChoice,
  onClose,
}) {
  if (!tier) return null;
  const list = resources && resources.length > 0 ? resources : HELPLINE_DEFAULTS;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <h3 style={{ marginTop: 0, color: tier === "red" ? "#7D2626" : "#7A5200" }}>
          {tier === "red" ? "Aapke liye abhi verified support" : "Quick Safety Check"}
        </h3>
        <p style={{ marginTop: 0 }}>{message}</p>

        {tier === "amber" && amberOptions ? (
          <div className="action-row" style={{ flexDirection: "column" }}>
            {amberOptions.map((opt) => (
              <button
                key={String(opt.isInDistress)}
                type="button"
                disabled={busy}
                className={`btn ${opt.isInDistress ? "btn-danger" : "btn-primary"}`}
                onClick={() => onAmberChoice(opt.isInDistress)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        ) : (
          <>
            <div className="helpline-list">
              {list.map((res) => (
                <a
                  key={res.number}
                  href={`tel:${res.number}`}
                  className="helpline-item"
                >
                  <span>{res.name}</span>
                  <span>{res.number}</span>
                </a>
              ))}
            </div>
            {onClose && (
              <button type="button" className="btn btn-soft" onClick={onClose}>
                Close
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
