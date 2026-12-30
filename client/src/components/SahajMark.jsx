export default function SahajMark({ size = 24, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M8.5 15a7.5 7.5 0 0 1 15 0Z"
        fill="var(--primary, #5d5fef)"
        className="sahaj-mark-sun"
      />
      <rect
        x="5.5"
        y="17.5"
        width="21"
        height="3.2"
        rx="1.6"
        fill="var(--teal, #2a968e)"
      />
      <rect
        x="9.5"
        y="22.5"
        width="13"
        height="2.8"
        rx="1.4"
        fill="var(--teal, #2a968e)"
        opacity="0.52"
      />
    </svg>
  );
}
