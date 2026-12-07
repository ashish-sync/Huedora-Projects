/** Contact Directory verification / TYLO Certified indicator helpers. */

export const QIE_INDICATOR = Object.freeze({
  GREY: 'grey',
  AMBER: 'amber',
  GREEN: 'green',
  RED: 'red',
});

/** Display states shown next to Contact Name (priority: certified > verified > review > failed > none). */
export const QIE_DISPLAY = Object.freeze({
  NONE: 'none',
  REVIEW: 'review',
  VERIFIED: 'verified',
  CERTIFIED: 'certified',
  FAILED: 'failed',
});

export const QIE_TICK_LEGEND = Object.freeze([
  {
    id: 'verified',
    glyph: '✓',
    title: 'Single tick – Verified',
    description: 'Educational / Training document successfully verified.',
  },
  {
    id: 'certified',
    glyph: '✓✓',
    title: 'Double tick – TYLO Certified',
    description:
      'HCW has successfully completed verification and is officially TYLO Certified. Certificate is issued from Document One.',
  },
]);

const IN_PROGRESS_STATUSES = new Set([
  'queued',
  'processing',
  'hr_review',
  'held',
  'escalated',
]);

export function resolveQieIndicator({ url, summary } = {}) {
  const fromSummary = String(summary?.indicator || '').trim().toLowerCase();
  if (fromSummary === QIE_INDICATOR.GREEN
    || fromSummary === QIE_INDICATOR.RED
    || fromSummary === QIE_INDICATOR.AMBER
    || fromSummary === QIE_INDICATOR.GREY) {
    return fromSummary;
  }
  if (!String(url || '').trim()) return QIE_INDICATOR.GREY;
  return QIE_INDICATOR.AMBER;
}

/**
 * Contact Directory glyph state.
 * Not Submitted → none; Under Review → red circle; Verified → ✓; TYLO Certified → ✓✓.
 */
export function resolveQieDisplay({ url, summary, tyloCertified = false } = {}) {
  if (tyloCertified) return QIE_DISPLAY.CERTIFIED;

  const indicator = resolveQieIndicator({ url, summary });
  const status = String(summary?.status || '').trim().toLowerCase();
  const hasDoc = Boolean(String(url || '').trim() || summary?.verificationId);

  if (indicator === QIE_INDICATOR.GREEN) return QIE_DISPLAY.VERIFIED;
  if (indicator === QIE_INDICATOR.RED) return QIE_DISPLAY.FAILED;
  if (indicator === QIE_INDICATOR.AMBER || IN_PROGRESS_STATUSES.has(status)) {
    return QIE_DISPLAY.REVIEW;
  }
  if (!hasDoc) return QIE_DISPLAY.NONE;
  return QIE_DISPLAY.REVIEW;
}

export function qieIndicatorLabel(indicatorOrDisplay) {
  const key = String(indicatorOrDisplay || '').trim().toLowerCase();
  switch (key) {
    case QIE_DISPLAY.CERTIFIED:
    case 'certified':
      return 'Double tick – TYLO Certified';
    case QIE_DISPLAY.VERIFIED:
    case QIE_INDICATOR.GREEN:
      return 'Single tick – Verified';
    case QIE_DISPLAY.REVIEW:
      return 'Under Review';
    case QIE_DISPLAY.FAILED:
    case QIE_INDICATOR.RED:
      return 'Discrepancy or unsuccessful verification';
    case QIE_INDICATOR.AMBER:
      return 'Under Review';
    default:
      return 'Educational certificate not uploaded';
  }
}

export function qieIndicatorGlyph(indicatorOrDisplay) {
  const key = String(indicatorOrDisplay || '').trim().toLowerCase();
  switch (key) {
    case QIE_DISPLAY.CERTIFIED:
      return '✓✓';
    case QIE_DISPLAY.VERIFIED:
    case QIE_INDICATOR.GREEN:
      return '✓';
    case QIE_DISPLAY.FAILED:
    case QIE_INDICATOR.RED:
      return '✕';
    case QIE_DISPLAY.REVIEW:
    case QIE_INDICATOR.AMBER:
      return '●';
    default:
      return '○';
  }
}

/** CSS modifier for the indicator button (maps display → style token). */
export function qieIndicatorClass(display) {
  switch (display) {
    case QIE_DISPLAY.CERTIFIED:
    case QIE_DISPLAY.VERIFIED:
      return 'green';
    case QIE_DISPLAY.REVIEW:
      return 'review';
    case QIE_DISPLAY.FAILED:
      return 'red';
    default:
      return 'grey';
  }
}
