import { describe, expect, it } from 'vitest';
import { campToForm, emptyLifecycleForm } from './campLifecycle.js';
import { validateRequestStageForm } from '../utils/validateRequestStage.js';

describe('camp start time on the staff form', () => {
  it('starts blank, and must be entered', () => {
    const form = emptyLifecycleForm();
    expect([form.startTime, form.endTime, form.campSlot]).toEqual(['', '', '']);
    const errors = validateRequestStageForm(form);
    expect(errors).toContain('Camp start time is required');
    expect(errors).toContain('Camp end time is required');
  });

  it('keeps the note that the camp date could not be read', () => {
    expect(emptyLifecycleForm().campDateUnconfirmed).toBe(false);
    expect(campToForm({ campDate: '2027-01-15', campDateUnconfirmed: true }).campDateUnconfirmed).toBe(true);
  });

  it('keeps the note that nobody gave a time', () => {
    expect(campToForm({ startTime: '09:00', startTimeMissing: true }).startTimeMissing).toBe(true);
    expect(campToForm({ startTime: '09:00' }).startTimeMissing).toBe(false);
  });
});
