import { useEffect, useState } from "react";
import { REVIEW_TAGS, STAR_LABELS } from "../constants/reviews.js";
import { apiRequest } from "../services/api.js";
import "../styles/review.css";

export default function ReviewModal({
  open,
  sessionId,
  partnerAlias = "Peer",
  initialReview = null,
  onClose,
  onSaved,
}) {
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [tags, setTags] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setRating(initialReview?.rating || 0);
    setHoverRating(0);
    setComment(initialReview?.comment || "");
    setTags(Array.isArray(initialReview?.tags) ? initialReview.tags : []);
    setError("");
  }, [open, initialReview]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function toggleTag(id) {
    setTags((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!rating) {
      setError("Please tap a star rating (1–5).");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const data = await apiRequest(`/sessions/${sessionId}/review`, {
        method: "POST",
        body: { rating, comment: comment.trim(), tags },
      });
      onSaved?.(data.review, data);
      onClose?.();
    } catch (err) {
      setError(err.message || "Could not save review.");
    } finally {
      setBusy(false);
    }
  }

  const displayStar = hoverRating || rating;

  return (
    <div
      className="rv-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Give review"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <form className="rv-card" onSubmit={handleSubmit}>
        <div className="rv-head">
          <div>
            <h3>{initialReview ? "Edit your review" : `Review ${partnerAlias}`}</h3>
            <p>Aapka honest note doosre users ko safe peers dhoondhne mein madad karega.</p>
          </div>
          <button type="button" className="rv-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        {error && <div className="rv-error" role="alert">{error}</div>}

        <div className="rv-stars-box">
          <div className="rv-stars" onMouseLeave={() => setHoverRating(0)}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                className={`rv-star ${displayStar >= star ? "active" : ""}`}
                onMouseEnter={() => setHoverRating(star)}
                onClick={() => setRating(star)}
                aria-label={`${star} star`}
              >
                ★
              </button>
            ))}
          </div>
          <div className="rv-star-label">
            {displayStar ? `${displayStar}/5 · ${STAR_LABELS[displayStar]}` : "Tap a star to rate"}
          </div>
        </div>

        <div>
          <div className="rv-section-label">
            What stood out? <span>{tags.length}/4 max</span>
          </div>
          <div className="rv-tags">
            {REVIEW_TAGS.map((tag) => {
              const selected = tags.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  disabled={!selected && tags.length >= 4}
                  className={`rv-tag ${selected ? "selected" : ""}`}
                  onClick={() => toggleTag(tag.id)}
                >
                  {tag.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="rv-section-label">
            Write a short note <span>{comment.length}/400</span>
          </div>
          <textarea
            className="rv-textarea"
            maxLength={400}
            placeholder="Chat kaisa raha? Jo accha laga ya helpful tha woh yahan likho (no phone numbers or @handles)."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </div>

        <div className="rv-actions">
          <button type="button" className="rv-btn-cancel" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="rv-btn-save" disabled={busy || !rating}>
            {busy ? "Saving..." : initialReview ? "Update Review" : "Submit Review"}
          </button>
        </div>
      </form>
    </div>
  );
}
