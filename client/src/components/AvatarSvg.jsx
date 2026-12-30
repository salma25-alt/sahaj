import { getAvatarMeta } from "../constants/avatars.js";

function renderGlyph(id) {
  switch (id) {
    case "tea_cup":
      return (
        <>
          <rect x="18" y="28" width="24" height="19" rx="7" fill="#1F7A94" />
          <path d="M42 32H45C48 32 50 34.2 50 37C50 39.8 48 42 45 42H42" stroke="#1F7A94" strokeWidth="3.2" fill="none" strokeLinecap="round" />
          <path d="M26 23C26 19 29 19 29 16M33 23C33 19 36 19 36 16" stroke="#2A968E" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        </>
      );
    case "calm_leaf":
      return (
        <>
          <path d="M32 14C46 21 49 36 32 50C15 36 18 21 32 14Z" fill="#2E7D5B" />
          <path d="M32 21V44" stroke="#E4F1E4" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M32 33L39 28M32 36L25 31" stroke="#E4F1E4" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case "soft_cloud":
      return (
        <path
          d="M20 42H44C48.4 42 52 38.6 52 34.4C52 30.6 49.1 27.4 45.3 26.9C44 21.3 39 17 33 17C26.4 17 21 22 20.5 28.4C16.8 29.1 14 32.3 14 36.1C14 39.4 16.7 42 20 42Z"
          fill="#4A89B8"
        />
      );
    case "crescent_moon":
      return (
        <>
          <path d="M39 17C29 18 22 26.5 23 36.5C24 44.5 31 50 39 50C32.5 50.5 25 46.5 22 40C17.8 31 22.5 19.8 32 17.5C34.4 16.9 36.8 16.8 39 17Z" fill="#5B4D9B" />
          <circle cx="43" cy="24" r="2.6" fill="#D5A645" />
          <circle cx="46" cy="34" r="1.8" fill="#8B7DC8" />
        </>
      );
    case "origami_boat":
      return (
        <>
          <path d="M32 16L43 34H21L32 16Z" fill="#2A968E" />
          <path d="M13 36H51L44 46H20L13 36Z" fill="#1F7A94" />
        </>
      );
    case "mountain_peak":
      return (
        <>
          <path d="M13 46L27 21L41 46H13Z" fill="#3B7A68" />
          <path d="M29 46L39 27L51 46H29Z" fill="#244B3C" />
          <path d="M27 21L31.5 29H22.5L27 21Z" fill="#F3F7F5" />
        </>
      );
    case "lotus_bloom":
      return (
        <>
          <ellipse cx="22" cy="35" rx="7" ry="11" transform="rotate(-28 22 35)" fill="#E39BB0" />
          <ellipse cx="42" cy="35" rx="7" ry="11" transform="rotate(28 42 35)" fill="#E39BB0" />
          <ellipse cx="32" cy="31" rx="8" ry="13" fill="#C96482" />
          <path d="M19 45H45" stroke="#5A8F73" strokeWidth="3" strokeLinecap="round" />
        </>
      );
    case "rain_drop":
      return (
        <>
          <path d="M32 14C32 14 46 29.5 46 39C46 46.7 39.7 52 32 52C24.3 52 18 46.7 18 39C18 29.5 32 14 32 14Z" fill="#2A84B0" />
          <path d="M26 39C26 42.5 28.4 45 31.5 45.5" stroke="#D9F0FA" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        </>
      );
    case "warm_sun":
      return (
        <>
          <circle cx="32" cy="32" r="12" fill="#E69A32" />
          <path d="M32 12V16M32 48V52M12 32H16M48 32H52M18 18L21 21M43 43L46 46M46 18L43 21M21 43L18 46" stroke="#E69A32" strokeWidth="3" strokeLinecap="round" />
        </>
      );
    case "pine_tree":
      return (
        <>
          <path d="M32 13L45 31H19L32 13Z" fill="#3F825A" />
          <path d="M32 24L47 42H17L32 24Z" fill="#244B3C" />
          <rect x="29" y="42" width="6" height="8" rx="2" fill="#805D43" />
        </>
      );
    case "paper_plane":
      return (
        <>
          <path d="M13 31L50 17L40 48L29 37L13 31Z" fill="#D26E4D" />
          <path d="M50 17L29 37L26 45L29 37" stroke="#FFF4EE" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );
    case "minimal_default":
    default:
      return (
        <>
          <circle cx="32" cy="24.5" r="9.5" fill="#6D8C9A" />
          <path d="M16 49C16 40.2 23.2 35.5 32 35.5C40.8 35.5 48 40.2 48 49" fill="#6D8C9A" />
        </>
      );
  }
}

export default function AvatarSvg({ avatarId = "minimal_default", size = 40, className = "" }) {
  const meta = getAvatarMeta(avatarId);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-label={meta.label}
      style={{ borderRadius: "50%", flexShrink: 0, display: "block" }}
    >
      <circle cx="32" cy="32" r="32" fill={meta.bg} />
      {renderGlyph(meta.id)}
    </svg>
  );
}
