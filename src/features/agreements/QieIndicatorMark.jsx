import { QIE_DISPLAY, QIE_INDICATOR, resolveQieDisplay } from './qieIndicators.js';

/**
 * Crisp SVG marks for Contact Directory / QIE status chips.
 * Prefer this over text glyphs (✓✓) for sharper UI.
 */
export default function QieIndicatorMark({
  display = '',
  indicator = '',
  url = '',
  summary = null,
  tyloCertified = false,
  className = '',
}) {
  const resolved = display
    || (tyloCertified || url || summary
      ? resolveQieDisplay({ url, summary, tyloCertified })
      : '')
    || String(indicator || '').trim().toLowerCase();

  const key = String(resolved || '').trim().toLowerCase();
  const markClass = className ? `qie-mark ${className}` : 'qie-mark';

  if (key === QIE_DISPLAY.CERTIFIED || key === 'certified') {
    return (
      <svg className={`${markClass} qie-mark--certified`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="10.25" fill="currentColor" opacity="0.12" />
        <circle cx="12" cy="12" r="10.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M5.6 12.4 8.3 15.1 13.5 8.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M9.4 12.4 12.1 15.1 17.4 8.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (key === QIE_DISPLAY.VERIFIED || key === QIE_INDICATOR.GREEN || key === 'green' || key === 'verified') {
    return (
      <svg className={`${markClass} qie-mark--verified`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="10.25" fill="currentColor" opacity="0.12" />
        <circle cx="12" cy="12" r="10.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M7.2 12.3 10.4 15.5 16.8 8.7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (key === QIE_DISPLAY.FAILED || key === QIE_INDICATOR.RED || key === 'red' || key === 'failed') {
    return (
      <svg className={`${markClass} qie-mark--failed`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="10.25" fill="currentColor" opacity="0.12" />
        <circle cx="12" cy="12" r="10.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M8.4 8.4 15.6 15.6M15.6 8.4 8.4 15.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (key === QIE_DISPLAY.REVIEW || key === QIE_INDICATOR.AMBER || key === 'amber' || key === 'review') {
    return (
      <svg className={`${markClass} qie-mark--review`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="10.25" fill="currentColor" opacity="0.12" />
        <circle cx="12" cy="12" r="10.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="12" cy="12" r="3.4" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg className={`${markClass} qie-mark--none`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="10.25" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />
    </svg>
  );
}
