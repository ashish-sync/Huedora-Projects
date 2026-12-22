/** Words and small sums for the healthcare worker scorecard. The scores come from the server. */

export const BANDS = {
  strong: { label: 'Strong', tone: 'ok' },
  on_track: { label: 'On track', tone: 'info' },
  support: { label: 'Needs support', tone: 'warn' },
  none: { label: 'Not enough data', tone: 'neutral' },
};

const MONTH = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' });
export const monthName = (month) => MONTH.format(new Date(`${month}-01T00:00:00Z`));

export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The measure that costs this worker the most marks, or null when none does. */
export function biggestGap(row, kpis) {
  let worst = null;
  for (const kpi of kpis) {
    const { points } = row.kpis.find((k) => k.key === kpi.key) || {};
    if (points == null || points >= 100) continue;
    const lost = (100 - points) * kpi.weight;
    if (!worst || lost > worst.lost) worst = { ...kpi, lost };
  }
  return worst;
}

export function whyNoScore(row, rules) {
  return row.reason === 'few_camps' ? `${row.camps.length} of ${rules.minCamps} camps needed` : 'Too few details filled in';
}

/** What went against the worker on one camp, in words. Empty when nothing did. */
export function campIssues(camp) {
  if (!camp.held) return [`Camp lost: ${camp.note}`];
  const { punctuality, selfie, grooming, escalations } = camp.results;
  return [
    punctuality === 0 && 'More than 15 minutes late',
    punctuality === 0.5 && '6 to 15 minutes late',
    selfie === 0 && 'In Selfie late or away from the clinic',
    grooming === 0 && 'Attire or lab coat issue',
    escalations === 0 && `Escalation: ${camp.note}`,
  ].filter(Boolean);
}
