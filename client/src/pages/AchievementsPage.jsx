import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../services/api.js";
import {
  downloadBadgeSvg,
  downloadCertificateSvg,
  getBadgeProgress,
  getCertificateId,
} from "../utils/badgeSvg.js";

export default function AchievementsPage() {
  const [badge, setBadge] = useState(null);
  const [filter, setFilter] = useState("all");
  const [selectedMilestone, setSelectedMilestone] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest("/users/listener-badge")
      .then((data) => setBadge(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="center-state">Loading your badges &amp; certificates...</div>;
  }

  const progress = getBadgeProgress(badge);
  const activeMilestone =
    selectedMilestone && progress.unlockedMilestones.includes(selectedMilestone)
      ? selectedMilestone
      : progress.certificateMilestone;

  const filteredTiers = progress.tiers.filter((t) => {
    if (filter === "earned") return t.unlocked;
    if (filter === "locked") return !t.unlocked;
    return true;
  });

  const certGoal = progress.nextMilestone || 50;

  return (
    <div className="stack">
      <div
        className="no-print"
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}
      >
        <Link to="/profile" className="page-crumb">← Back to Profile</Link>
        <Link to="/listener" className="btn btn-soft btn-sm">Open Listener Hub</Link>
      </div>

      <section className="pulse-banner no-print">
        <div>
          <span className="section-tag">Badges &amp; Certificates Vault</span>
          <h1>{progress.earned ? `Unlocked: ${progress.tierName}` : "Certificate Progress"}</h1>
          <p className="muted" style={{ margin: "0 0 10px" }}>
            {progress.positiveUsers} unique good reviews ({progress.minStars}★+) · {progress.chats} chats · {progress.mins}m listening
          </p>
          <div className="progress-track" aria-label="Certificate milestone progress">
            <div className="progress-fill" style={{ width: `${progress.pct}%` }} />
          </div>
          <small className="muted" style={{ display: "block", marginTop: 6 }}>
            {progress.nextLabel}
          </small>
        </div>
        <div className="pulse-zero">
          <strong>{progress.unlockedMilestones.length}/3</strong>
          <span>Certificates Unlocked</span>
        </div>
      </section>

      {progress.earned ? (
        <section className="stack">
          {progress.unlockedMilestones.length > 1 && (
            <div className="filter-pills no-print">
              {progress.unlockedMilestones.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`topic-chip ${activeMilestone === m ? "selected" : ""}`}
                  onClick={() => setSelectedMilestone(m)}
                >
                  {m}+ Certificate
                </button>
              ))}
            </div>
          )}

          <div className="cert-preview">
            <div className="cert-inner">
              <span className="section-tag">Sahaj Peer Support</span>
              <h2 style={{ margin: "6px 0 4px", fontSize: "1.9rem" }}>
                Certificate of Appreciation
              </h2>
              <p className="muted" style={{ margin: 0 }}>
                Is certificate ke zariye hum respect karte hain
              </p>
              <div className="cert-alias">{badge.anonymousAlias}</div>
              <p style={{ margin: "8px 0 2px", fontSize: "1.2rem", fontWeight: 700, color: "var(--teal)" }}>
                {activeMilestone}+ users ki madad ki
              </p>
              <p className="muted" style={{ margin: 0, fontSize: "0.86rem" }}>
                {activeMilestone}+ alag users se positive ({progress.minStars}★–5★) peer review prapt karne par.
              </p>

              <div className="cert-meta-row">
                <div className="cert-box">
                  <small>Milestone</small>
                  <strong>{activeMilestone}+ Users Helped</strong>
                </div>
                <div className="cert-box">
                  <small>Record ID</small>
                  <strong>{getCertificateId(badge, activeMilestone)}</strong>
                </div>
                <div className="cert-box">
                  <small>Issued Date</small>
                  <strong>{new Date().toLocaleDateString("en-IN")}</strong>
                </div>
              </div>

              <p className="muted" style={{ fontSize: "0.75rem", margin: "12px 0 0" }}>
                {badge.disclaimer}
              </p>
            </div>
          </div>

          <div className="action-row no-print">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => downloadCertificateSvg(badge, activeMilestone)}
            >
              Download {activeMilestone}+ Certificate (SVG)
            </button>
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => downloadBadgeSvg(badge, activeMilestone)}
            >
              Download Badge (SVG)
            </button>
            <button type="button" className="btn btn-outline" onClick={() => window.print()}>
              Print / Save as PDF
            </button>
          </div>
        </section>
      ) : (
        <section className="card no-print">
          <h2 style={{ margin: "0 0 6px", fontSize: "1.2rem" }}>
            Certificate locked ({progress.positiveUsers}/{certGoal} unique good reviews)
          </h2>
          <p className="muted" style={{ margin: "0 0 14px" }}>
            Certificate tabhi unlock hoga jab kam se kam <strong>10 alag users</strong> aapko{" "}
            <strong>{progress.minStars}★–5★ (good/best) review</strong> denge. Ek hi user ke multiple
            reviews sirf <strong>1</strong> count hote hain. Pehle milestone par{" "}
            <strong>“10+ users ki madad ki”</strong> aur uske baad <strong>20+</strong> aur{" "}
            <strong>50+</strong> certificate unlock honge.
          </p>
          <Link to="/listener" className="btn btn-primary btn-sm">Go to Listener Hub</Link>
        </section>
      )}

      <section className="card no-print">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <h2 style={{ margin: 0, fontSize: "1.2rem" }}>All Milestones</h2>
          <div className="filter-pills">
            {["all", "earned", "locked"].map((tab) => (
              <button
                key={tab}
                type="button"
                className={`topic-chip ${filter === tab ? "selected" : ""}`}
                onClick={() => setFilter(tab)}
                style={{ textTransform: "capitalize" }}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="ach-grid">
          {filteredTiers.length === 0 ? (
            <p className="muted">Nothing in this category yet.</p>
          ) : (
            filteredTiers.map((tier) => (
              <div key={tier.id} className={`ach-card ${tier.unlocked ? "unlocked" : ""}`}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <strong style={{ fontSize: "1rem" }}>{tier.title}</strong>
                  <span className="tier-pill">{tier.unlocked ? "Unlocked" : "Locked"}</span>
                </div>
                <p style={{ margin: "0 0 4px", fontSize: "0.84rem" }}>{tier.desc}</p>
                <small className="muted">Requirement: {tier.req}</small>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
