/**
 * Exact TYLO brand logo for the login page (hero-level mark).
 */
export default function TyloLoginLogo({ className = '' }) {
  const rootClass = ['ll-tylo-mark', className].filter(Boolean).join(' ');

  return (
    <div className={rootClass}>
      <img
        className="ll-tylo-mark__logo"
        src="/brand/tylo-logo-clear.png"
        alt="TYLO — Bringing Healthcare Closer"
        draggable={false}
        onError={(e) => {
          if (e.currentTarget.dataset.fallback === '1') return;
          e.currentTarget.dataset.fallback = '1';
          e.currentTarget.src = '/brand/tylo-logo.jpg';
        }}
      />
    </div>
  );
}
