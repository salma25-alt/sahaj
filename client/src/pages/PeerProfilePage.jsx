import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AvatarSvg from "../components/AvatarSvg.jsx";
import ReviewModal from "../components/ReviewModal.jsx";
import { LANGUAGES, REPORT_REASONS, SAFE_TOPICS } from "../constants/domain.js";
import { REVIEW_TAG_MAP } from "../constants/reviews.js";
import { apiRequest } from "../services/api.js";
import "../styles/peerProfile.css";

function formatAlias(raw) {
  const s = String(raw || "Anonymous peer").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "Anonymous peer";
}

function getTopicLabel(id) {
  return SAFE_TOPICS.find((t) => t.id === id)?.label || "General Support";
}

function getLangLabel(id) {
  return LANGUAGES.find((l) => l.id === id)?.label || id || "Hinglish";
}

function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatMemberSince(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
  });
}

function formatStatusLabel(p) {
  if (p.liveMode === "ready_to_listen") return "Ready to Listen";
  if (p.isOnline) return "Online";
  return "Offline";
}

export default function PeerProfilePage() {
  const { userId } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reviewFilter, setReviewFilter] = useState("all");
  const [reviewOpen, setReviewOpen] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("unsolicited_advice");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportNotice, setReportNotice] = useState("");

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiRequest(`/users/peer/${userId}`);
      setData(res);
    } catch (err) {
      setError(err.message || "Profile could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const filteredReviews = useMemo(() => {
    const list = data?.reviews || [];
    if (reviewFilter === "comments") {
      return list.filter((r) => Boolean(r.comment && r.comment.trim()));
    }
    if (reviewFilter === "five") {
      return list.filter((r) => r.rating === 5);
    }
    return list;
  }, [data, reviewFilter]);

  async function handleReport(e) {
    e.preventDefault();
    const sid = data?.relationship?.latestSessionId;
    if (!sid) return;
    setReportBusy(true);
    setReportNotice("");
    try {
      await apiRequest(`/sessions/${sid}/report`, {
        method: "POST",
        body: { reasonCode: reportReason, switchNow: false },
      });
      setReportOpen(false);
      setReportNotice("Thank you — your report has been logged for safety review.");
    } catch (err) {
      setReportNotice(err.message || "Could not submit report.");
      setReportOpen(false);
    } finally {
      setReportBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="pp-page">
        <div className="pp-card" style={{ textAlign: "center" }}>
          Loading profile...
        </div>
      </div>
    );
  }

  if (error || !data?.profile) {
    return (
      <div className="pp-page">
        <div className="pp-topbar">
          <button type="button" className="pp-back" onClick={() => navigate(-1)}>
            ← Back
          </button>
        </div>
        <div className="pp-card" style={{ textAlign: "center" }}>
          <h2 style={{ marginBottom: 8 }}>Profile unavailable</h2>
          <p className="muted">{error || "This peer profile was not found."}</p>
        </div>
      </div>
    );
  }

  const { profile, ratingBreakdown, topTags, relationship, reviews } = data;
  const totalReviews = profile.ratingCount || 0;

  return (
    <div className="pp-page">
      <div className="pp-topbar">
        <button type="button" className="pp-back" onClick={() => navigate(-1)}>
          ← Back
        </button>
        <Link to="/chats" className="pp-back">
          Open Chats
        </Link>
      </div>

      {reportNotice && (
        <div className="alert alert-success" style={{ margin: 0 }}>
          {reportNotice}
        </div>
      )}

      {/* Hero card */}
      <section className="pp-card pp-hero">
        <div className="pp-id">
          <div className="pp-avatar-wrap">
            <AvatarSvg avatarId={profile.avatarId} size={78} />
            <span
              className={`pp-status-dot ${
                profile.isOnline || profile.liveMode === "ready_to_listen" ? "online" : ""
              }`}
              title={formatStatusLabel(profile)}
            />
          </div>

          <div className="pp-id-copy">
            <div className="pp-title-row">
              <h1>{formatAlias(profile.alias)}</h1>
              <span className="pp-badge-pill">{profile.tier}</span>
            </div>

            <div className="pp-meta-line">
              <span>● {formatStatusLabel(profile)}</span>
              <span>{getLangLabel(profile.preferredLanguage)}</span>
              <span>Age {profile.ageBracket}</span>
              {profile.memberSince && <span>Joined {formatMemberSince(profile.memberSince)}</span>}
            </div>

            {profile.bio ? (
              <p className="pp-bio">{profile.bio}</p>
            ) : (
              <p className="pp-bio" style={{ color: "var(--text-soft, #536b7f)" }}>
                Anonymous peer member on Sahaj.
              </p>
            )}

            {profile.canSupportTopics?.length > 0 && (
              <div className="pp-topics">
                {profile.canSupportTopics.map((tid) => (
                  <span key={tid} className="pp-topic-chip">
                    {getTopicLabel(tid)}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="pp-actions">
          {relationship?.isSelf ? (
            <Link to="/profile/edit" className="pp-btn-primary">
              Edit My Profile
            </Link>
          ) : relationship?.hasChatted ? (
            <>
              <Link
                to={`/chats?open=${relationship.latestSessionId}`}
                className="pp-btn-primary"
              >
                Continue Chat
              </Link>
              <button
                type="button"
                className="pp-btn-outline"
                onClick={() => setReviewOpen(true)}
              >
                {relationship.myReview ? "Edit Your Review" : "★ Give Review"}
              </button>
              {relationship.myRole === "seeker" && (
                <button
                  type="button"
                  className="pp-report-link"
                  onClick={() => setReportOpen(true)}
                >
                  Report peer
                </button>
              )}
            </>
          ) : (
            <Link to="/home" className="pp-btn-primary">
              Request Support
            </Link>
          )}
        </div>
      </section>

      {/* Stats */}
      <div className="pp-stats">
        <div className="pp-stat">
          <strong>{profile.ratingAvg != null ? `${profile.ratingAvg} ★` : "—"}</strong>
          <span>Average rating</span>
        </div>
        <div className="pp-stat">
          <strong>{totalReviews}</strong>
          <span>Total review{totalReviews === 1 ? "" : "s"}</span>
        </div>
        <div className="pp-stat">
          <strong>{profile.completedListenerChats || 0}</strong>
          <span>Completed sessions</span>
        </div>
        <div className="pp-stat">
          <strong>{profile.verifiedListeningMinutes || 0}m</strong>
          <span>Verified listening</span>
        </div>
      </div>

      {/* Breakdown & Written Reviews */}
      <div className="pp-grid">
        <section className="pp-card">
          <h2>Rating breakdown</h2>
          <div className="pp-bars">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = ratingBreakdown?.[star] || 0;
              const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
              return (
                <div key={star} className="pp-bar-row">
                  <span>{star} ★</span>
                  <div className="pp-bar-track">
                    <div className="pp-bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                  <span style={{ textAlign: "right" }}>{count}</span>
                </div>
              );
            })}
          </div>

          <div className="pp-tag-summary">
            <h3>What people appreciate</h3>
            {topTags?.length > 0 ? (
              <div className="pp-tag-list">
                {topTags.map((t) => (
                  <span key={t.id} className="pp-tag-pill">
                    {t.label} · {t.count}
                  </span>
                ))}
              </div>
            ) : (
              <span style={{ fontSize: "0.82rem", color: "var(--text-soft, #536b7f)" }}>
                Tags appear as reviews come in.
              </span>
            )}
          </div>
        </section>

        <section className="pp-card">
          <div className="pp-reviews-head">
            <h2>Reviews ({totalReviews})</h2>
            {reviews?.length > 0 && (
              <div className="pp-filters">
                <button
                  type="button"
                  className={`pp-filter ${reviewFilter === "all" ? "active" : ""}`}
                  onClick={() => setReviewFilter("all")}
                >
                  All
                </button>
                <button
                  type="button"
                  className={`pp-filter ${reviewFilter === "comments" ? "active" : ""}`}
                  onClick={() => setReviewFilter("comments")}
                >
                  With notes
                </button>
                <button
                  type="button"
                  className={`pp-filter ${reviewFilter === "five" ? "active" : ""}`}
                  onClick={() => setReviewFilter("five")}
                >
                  5★ only
                </button>
              </div>
            )}
          </div>

          {filteredReviews.length === 0 ? (
            <div className="pp-empty">
              {totalReviews === 0
                ? "Abhi tak koi review nahi hai. Chat ke baad pehla review de sakte ho!"
                : "Is filter ke liye koi review nahi mila."}
            </div>
          ) : (
            <div className="pp-review-list">
              {filteredReviews.map((r) => (
                <article key={r.id} className="pp-review-item">
                  <div className="pp-review-top">
                    <Link
                      to={r.isMine ? "/profile" : `/peer/${r.reviewer.id}`}
                      className="pp-reviewer-link"
                    >
                      <AvatarSvg avatarId={r.reviewer.avatarId} size={36} />
                      <div>
                        <strong>
                          {formatAlias(r.reviewer.alias)} {r.isMine ? "(You)" : ""}
                        </strong>
                        <small>
                          {formatDate(r.updatedAt || r.createdAt)} · {getTopicLabel(r.topic)}
                        </small>
                      </div>
                    </Link>

                    <div className="pp-review-stars" aria-label={`${r.rating} out of 5 stars`}>
                      {"★".repeat(r.rating)}
                      <span>{"★".repeat(5 - r.rating)}</span>
                    </div>
                  </div>

                  {r.comment ? (
                    <p className="pp-review-quote">“{r.comment}”</p>
                  ) : (
                    <p className="pp-review-quote" style={{ color: "var(--text-soft, #536b7f)", fontStyle: "italic" }}>
                      Rated {r.rating}/5 without a written note.
                    </p>
                  )}

                  {r.tags?.length > 0 && (
                    <div className="pp-review-tags">
                      {r.tags.map((tid) => (
                        <span key={tid} className="pp-review-tag">
                          {REVIEW_TAG_MAP[tid] || tid}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {relationship?.latestSessionId && (
        <ReviewModal
          open={reviewOpen}
          sessionId={relationship.latestSessionId}
          partnerAlias={formatAlias(profile.alias)}
          initialReview={relationship.myReview}
          onClose={() => setReviewOpen(false)}
          onSaved={() => void loadProfile()}
        />
      )}

      {reportOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-card form-grid" onSubmit={handleReport}>
            <h3 style={{ margin: 0 }}>Report Peer</h3>
            <p className="muted" style={{ margin: 0 }}>
              Flag this peer for review by safety moderation. Your chat history stays intact.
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
            <div className="action-row">
              <button type="submit" className="btn btn-danger" disabled={reportBusy}>
                {reportBusy ? "Submitting..." : "Submit Report"}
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
