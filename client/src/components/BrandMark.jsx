export function BrandMark({ size = 24 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className="brand-mark"
    >
      <rect
        x="2"
        y="4"
        width="20"
        height="16"
        rx="4.5"
        className="brand-mark-bg"
      />
      <path
        d="M6.5 14.25C7.6 11.4 9.65 10 12 10C14.35 10 16.4 11.4 17.5 14.25"
        strokeWidth="2"
        strokeLinecap="round"
        className="brand-mark-arc"
      />
      <circle cx="7" cy="15.25" r="1.5" className="brand-mark-dot" />
      <circle cx="17" cy="15.25" r="1.5" className="brand-mark-dot" />
    </svg>
  )
}
