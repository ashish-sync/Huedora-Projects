import {
  qieIndicatorClass,
  qieIndicatorGlyph,
  qieIndicatorLabel,
  resolveQieDisplay,
  QIE_DISPLAY,
} from './qieIndicators.js';

export default function QieIndicator({
  url = '',
  summary = null,
  tyloCertified = false,
  onOpen,
  className = '',
  disabled = false,
}) {
  const display = resolveQieDisplay({ url, summary, tyloCertified });
  if (display === QIE_DISPLAY.NONE) return null;

  const label = qieIndicatorLabel(display);
  const glyph = qieIndicatorGlyph(display);
  const tone = qieIndicatorClass(display);
  const canOpen = Boolean(summary?.verificationId) && typeof onOpen === 'function';

  return (
    <button
      type="button"
      className={`qie-indicator qie-indicator--${tone}${className ? ` ${className}` : ''}`}
      title={label}
      aria-label={label}
      disabled={disabled || !canOpen}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (canOpen) onOpen(summary.verificationId);
      }}
    >
      <span className="qie-indicator__glyph" aria-hidden="true">{glyph}</span>
    </button>
  );
}
