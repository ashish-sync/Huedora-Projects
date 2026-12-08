import { describe, expect, it } from 'vitest';
import { filterDrillDownCamps } from './ClientOneDrillDownView.jsx';

const camps = [
  {
    id: 'short',
    campDate: '2026-12-08',
    requestDate: '2026-12-06',
    analytics: { requestTimeline: 'Less than 5 Days' },
  },
  {
    id: 'long',
    campDate: '2026-12-20',
    requestDate: '2026-12-01',
    analytics: { requestTimeline: '5 or more Days' },
  },
];

describe('filterDrillDownCamps request timeline', () => {
  it('keeps camps under 5 days when the chart chip says < 5 Days', () => {
    const rows = filterDrillDownCamps(camps, {
      source: 'chart',
      key: 'requestTimeline',
      label: '< 5 Days',
    });
    expect(rows.map((row) => row.id)).toEqual(['short']);
  });

  it('keeps camps at 5 days or more when the chart chip says ≥ 5 Days', () => {
    const rows = filterDrillDownCamps(camps, {
      source: 'chart',
      key: 'requestTimeline',
      label: '≥ 5 Days',
    });
    expect(rows.map((row) => row.id)).toEqual(['long']);
  });
});
