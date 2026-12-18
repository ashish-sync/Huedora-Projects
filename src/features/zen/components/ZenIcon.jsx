/**
 * Zen's mark: a friendly helper bot with a headset (original artwork, `currentColor`).
 * Drawn on a 24px grid with simple shapes so it stays readable down to ~16px.
 */
export default function ZenIcon({ size = 18, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className || undefined}
      aria-hidden="true"
    >
      {/* headset band */}
      <path d="M4.6 11.2a7.4 7.4 0 0 1 14.8 0" />
      {/* ear cups */}
      <rect x="2.9" y="10.6" width="2.9" height="5.2" rx="1.45" fill="currentColor" stroke="none" />
      <rect x="18.2" y="10.6" width="2.9" height="5.2" rx="1.45" fill="currentColor" stroke="none" />
      {/* face */}
      <rect x="7" y="7.6" width="10" height="10" rx="3.6" />
      {/* eyes and smile */}
      <circle cx="10.1" cy="11.7" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="13.9" cy="11.7" r="1.05" fill="currentColor" stroke="none" />
      <path d="M10.2 14.4a2.1 2.1 0 0 0 3.6 0" />
      {/* mic boom */}
      <path d="M4.35 15.8c0 2.3 1.4 3.6 3.6 3.6h1.6" />
      <circle cx="10.4" cy="19.4" r="0.95" fill="currentColor" stroke="none" />
    </svg>
  );
}
