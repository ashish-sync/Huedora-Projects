import { describe, expect, it } from 'vitest';
import {
  activityLogExportFilename,
  activityRowToExportCells,
  buildActivityLogCsv,
  csvEscape,
} from './activityLogExport.js';

describe('activityLogExport', () => {
  it('escapes CSV cells that contain commas or quotes', () => {
    expect(csvEscape('plain')).toBe('plain');
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
  });

  it('builds a CSV with headers and described activity columns', () => {
    const csv = buildActivityLogCsv([
      {
        _id: 'a1',
        at: '2026-10-31T06:12:00.000Z',
        actorEmail: 'priya@tylo.test',
        action: 'camp_ops.approve',
        entityType: 'camp_ops_camp',
        entityId: 'camp-1',
        result: 'SUCCESS',
        after: { campId: '26-10-0042' },
      },
    ]);
    expect(csv.split('\r\n')[0]).toContain('When');
    expect(csv).toContain('priya@tylo.test');
    expect(csv).toContain('Approved a camp');
    expect(csv).toContain('camp_ops.approve');
    expect(activityRowToExportCells({
      _id: 'a1',
      at: '2026-10-31T06:12:00.000Z',
      actorEmail: 'priya@tylo.test',
      action: 'camp_ops.approve',
      result: 'SUCCESS',
    })[2]).toBe('Approved a camp');
  });

  it('names the download from applied filter dates', () => {
    expect(activityLogExportFilename(
      { from: '2026-01-01', to: '2026-01-31', status: 'SUCCESS', module: 'camp_ops' },
      new Date('2026-11-30T00:00:00'),
    )).toBe('activity-log_20261130_from-2026-01-01_to-2026-01-31_success_camp_ops.csv');
  });
});
