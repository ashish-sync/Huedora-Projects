import {
  qieIndicatorClass,
  qieIndicatorLabel,
  resolveQieDisplay,
  QIE_DISPLAY,
} from './qieIndicators.js';
import QieIndicatorMark from './QieIndicatorMark.jsx';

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
  const tone = qieIndicatorClass(display);
  const canOpen = Boolean(summary?.verificationId) && typeof onOpen === 'function';

  return (
    <button
      type="button"
      className={`qie-indicator qie-indicator--${tone}${display === QIE_DISPLAY.CERTIFIED ? ' qie-indicator--certified' : ''}${className ? ` ${className}` : ''}`}
      title={label}
      aria-label={label}
      disabled={disabled || !canOpen}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (canOpen) onOpen(summary.verificationId);
      }}
    >
      <QieIndicatorMark display={display} className="qie-indicator__mark" />
    </button>
  );
}
