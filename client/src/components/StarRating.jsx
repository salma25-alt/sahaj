import { useId } from "react";

const STAR_PATH =
  "M12 2.4l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.2l-5.8 3.06 1.11-6.46-4.7-4.58 6.49-.94L12 2.4z";

export default function StarRating({
  rating = null,
  count = 0,
  completedChats = 0,
  compact = false,
}) {
  const gradBaseId = useId();
  const hasRealRating = Number(count) > 0 && rating !== null && Number.isFinite(Number(rating));

  if (!hasRealRating) {
    return (
      <span className={`rating-empty ${compact ? "compact" : ""}`}>
        {completedChats > 0
          ? `No ratings yet · ${completedChats} chat${completedChats > 1 ? "s" : ""}`
          : "No rating yet"}
      </span>
    );
  }

  const safeRating = Math.max(0, Math.min(5, Number(rating)));
  const size = compact ? 15 : 19;

  return (
    <span className={`star-rating-wrap ${compact ? "compact" : ""}`} aria-label={`Rated ${safeRating.toFixed(1)} out of 5`}>
      <span className="stars-row" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((index) => {
          const fillPct = Math.max(0, Math.min(1, safeRating - (index - 1))) * 100;
          const gid = `${gradBaseId}-s-${index}`;
          return (
            <svg key={index} width={size} height={size} viewBox="0 0 24 24">
              <defs>
                <linearGradient id={gid} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset={`${fillPct}%`} stopColor="#E6A12D" />
                  <stop offset={`${fillPct}%`} stopColor="#DCE6EA" />
                </linearGradient>
              </defs>
              <path d={STAR_PATH} fill={`url(#${gid})`} />
            </svg>
          );
        })}
      </span>
      <strong className="rating-num">{safeRating.toFixed(1)}</strong>
      <span className="rating-count">({count})</span>
    </span>
  );
}
