import { describe, expect, it } from 'vitest';
import {
  checkPhoneInput,
  formatDay,
  initials,
  problemText,
  conversationTitle,
  newIdempotencyKey,
  renderTemplate,
  statusMeta,
  templateFieldCounts,
  templateFieldLabels,
  templatePreview,
  templateValueError,
  waitedFor,
  windowRemaining,
} from './whatsappUtils.js';

describe('whatsappUtils', () => {
  it('checks Indian and international numbers', () => {
    expect(checkPhoneInput('98765 43210')).toEqual({ ok: true, value: '9876543210' });
    expect(checkPhoneInput('919876543210')).toEqual({ ok: true, value: '9876543210' });
    expect(checkPhoneInput('09876543210')).toEqual({ ok: true, value: '9876543210' });
    expect(checkPhoneInput('+44 7700 900123')).toEqual({ ok: true, value: '+447700900123' });
    expect(checkPhoneInput('1234567890').ok).toBe(false);
    expect(checkPhoneInput('').ok).toBe(false);
    expect(checkPhoneInput('+12').ok).toBe(false);
  });

  it('renders template placeholders and keeps missing ones visible', () => {
    expect(renderTemplate('Hi {{1}} at {{2}}', ['Asha'])).toBe('Hi Asha at {{2}}');
    const t = { analysis: { headerText: 'For {{1}}', bodyText: 'Hello {{1}}', footerText: 'TYLO', bodyParamCount: 1, headerParamCount: 1 } };
    expect(templateFieldCounts(t)).toEqual({ body: 1, header: 1 });
    expect(templatePreview(t, { params: ['Asha'], headerParams: ['Camp'] })).toEqual({
      header: 'For Camp', body: 'Hello Asha', footer: 'TYLO', buttons: [],
    });
    expect(templateFieldCounts(null)).toEqual({ body: 0, header: 0 });
  });

  it('validates template values like the server does', () => {
    expect(templateValueError('ok')).toBe('');
    expect(templateValueError(' ')).toBe('Required');
    expect(templateValueError('a\nb')).toMatch(/line breaks/);
    expect(templateValueError('a     b')).toMatch(/four spaces/);
  });

  it('describes the reply window', () => {
    const now = Date.parse('2026-12-13T10:00:00Z');
    expect(windowRemaining('2026-12-13T13:12:00Z', now)).toBe('3 h 12 m');
    expect(windowRemaining('2026-12-13T10:00:30Z', now)).toBe('1 m');
    expect(windowRemaining('2026-12-13T09:00:00Z', now)).toBeNull();
    expect(windowRemaining(null, now)).toBeNull();
  });

  it('maps statuses and titles', () => {
    expect(statusMeta('read').icon).toBe('ticks');
    expect(statusMeta('ambiguous').label).toBe('Not confirmed');
    expect(statusMeta('weird').label).toBe('weird');
    expect(conversationTitle({ contact: { phoneMasked: '+91 98•••••210' } })).toBe('+91 98•••••210');
    expect(conversationTitle({ contact: { displayName: 'Asha', profileName: 'A' } })).toBe('Asha');
  });

  it('names each blank from the wording of the template', () => {
    expect(templateFieldLabels('*Camp Reminder*\n*Doctor Name:* Dr. {{1}}\n*Clinic Date:* {{2}}\n\nCall {{3}}.')).toEqual(['Doctor Name', 'Clinic Date', 'Value 3']);
    expect(templateFieldLabels('No blanks')).toEqual([]);
  });

  it('explains problems in plain words', () => {
    expect(problemText({ status: 'failed', lastError: { code: '131026', message: 'Message undeliverable' } })).toMatch(/not on WhatsApp/);
    expect(problemText({ status: 'failed', lastError: { code: '999', message: 'Odd' } })).toMatch(/could not deliver.*Odd/);
    expect(problemText({ status: 'blocked', blockedReason: 'Opted out' })).toBe('Opted out');
    expect(problemText({ status: 'ambiguous', lastError: { code: 'TIMEOUT' } })).toMatch(/may have been delivered/);
  });

  it('shows days, waiting time and initials', () => {
    const now = new Date('2026-12-24T12:00:00');
    expect(formatDay('2026-12-24T08:00:00', now)).toBe('Today');
    expect(formatDay('2026-12-23T23:00:00', now)).toBe('Yesterday');
    expect(formatDay('2026-12-18T08:00:00', now)).toBe('Fri, 18-12-2026');
    expect(waitedFor('2026-12-24T11:55:00', +now)).toBe('5 min');
    expect(waitedFor('2026-12-24T09:00:00', +now)).toBe('3 h');
    expect(waitedFor('2026-12-22T09:00:00', +now)).toBe('2 days');
    expect(initials('asha rani patil')).toBe('AP');
    expect(initials('+91 98•••••441')).toBe('#');
  });

  it('creates unique idempotency keys', () => {
    const a = newIdempotencyKey();
    expect(a).toMatch(/^ui-/);
    expect(newIdempotencyKey()).not.toBe(a);
  });
});
