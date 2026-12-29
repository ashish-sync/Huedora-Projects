import { describe, expect, it } from 'vitest';
import {
  deliveryStatusLabel,
  deliveryStatusTone,
  emailHealth,
  emptyEmailCentreSettings,
  filterDeliveries,
  groupRulesByModule,
  parseEmailCentreTab,
  renderWithSamples,
  ruleDeliveryLabel,
  settingsChanged,
  settingsError,
  templateChanged,
  templateDraft,
  templatePlaceholders,
  triggerLevelTone,
} from './tabs.js';

describe('Email Centre navigation', () => {
  it('parses current tabs and defaults to overview', () => {
    for (const id of ['overview', 'activity', 'mis', 'rules', 'templates', 'settings']) {
      expect(parseEmailCentreTab(id)).toBe(id);
    }
    expect(parseEmailCentreTab('TEMPLATES')).toBe('templates');
    expect(parseEmailCentreTab('')).toBe('overview');
    expect(parseEmailCentreTab('nope')).toBe('overview');
  });

  it('keeps old bookmarks working', () => {
    expect(parseEmailCentreTab('deliveries')).toBe('activity');
    expect(parseEmailCentreTab('triggers')).toBe('rules');
    expect(parseEmailCentreTab('policy')).toBe('settings');
    expect(parseEmailCentreTab('limits')).toBe('settings');
    expect(parseEmailCentreTab('home')).toBe('overview');
  });
});

describe('settings', () => {
  it('detects real changes only (number vs string, whitespace)', () => {
    const saved = emptyEmailCentreSettings();
    expect(settingsChanged({ ...saved, dailyQuota: '100' }, saved)).toBe(false);
    expect(settingsChanged({ ...saved, adminNotes: '  ' }, saved)).toBe(false);
    expect(settingsChanged({ ...saved, dailyQuota: '120' }, saved)).toBe(true);
    expect(settingsChanged({ ...saved, digest: { ...saved.digest, weekly: false } }, saved)).toBe(true);
  });

  it('validates limits', () => {
    const s = emptyEmailCentreSettings();
    expect(settingsError(s)).toBe('');
    expect(settingsError({ ...s, dailyQuota: 0 })).toMatch(/at least 1/);
    expect(settingsError({ ...s, dailyQuota: 2.5 })).toMatch(/whole number/);
    expect(settingsError({ ...s, dailyQuota: 500, directAdmin: { ...s.directAdmin, dailyLimit: 300 } })).toMatch(/above the hosting limit/);
  });
});

describe('emailHealth', () => {
  const base = { settings: { smtp: {} }, stats: { transportConfigured: true, queued: 3, failed: 0 } };
  it('points to Settings when SMTP is missing', () => {
    const h = emailHealth({ ...base, stats: { transportConfigured: false } }, { enabled: true });
    expect(h.tone).toBe('danger');
    expect(h.action).toBe('settings');
  });
  it('offers to turn sending on when paused', () => {
    const h = emailHealth(base, { enabled: false });
    expect(h.action).toBe('enable');
    expect(h.detail).toMatch(/3 waiting/);
  });
  it('sends people to failures when there are any', () => {
    expect(emailHealth({ ...base, stats: { ...base.stats, failed: 2 } }, { enabled: true }).action).toBe('activity-failed');
  });
  it('is quiet when all is well', () => {
    expect(emailHealth(base, { enabled: true })).toMatchObject({ tone: 'ok', action: null });
  });
});

describe('deliveries', () => {
  const rows = [
    { _id: '1', subject: 'Camp approved', to: ['asha@example.com'], status: 'sent' },
    { _id: '2', subject: 'Envelope', to: ['ravi@example.com'], status: 'failed', lastError: 'Mailbox full', templateCode: 'document-one-envelope' },
  ];
  it('searches subject, recipient, template and error', () => {
    expect(filterDeliveries(rows, 'ASHA').map((r) => r._id)).toEqual(['1']);
    expect(filterDeliveries(rows, 'mailbox').map((r) => r._id)).toEqual(['2']);
    expect(filterDeliveries(rows, 'envelope').map((r) => r._id)).toEqual(['2']);
    expect(filterDeliveries(rows, '')).toHaveLength(2);
  });
  it('labels statuses in plain words', () => {
    expect(deliveryStatusLabel('queued')).toBe('Waiting');
    expect(deliveryStatusLabel('cancelled')).toBe('Cancelled');
    expect(deliveryStatusLabel('bounced')).toBe('Bounced');
    expect(deliveryStatusTone('failed')).toBe('danger');
    expect(deliveryStatusTone('queued')).toBe('warn');
    expect(triggerLevelTone('critical')).toBe('danger');
  });
});

describe('rules', () => {
  it('describes delivery in plain words', () => {
    expect(ruleDeliveryLabel({ emailEnabled: false, emailMode: 'immediate' })).toBe('Off');
    expect(ruleDeliveryLabel({ emailEnabled: true, emailMode: 'immediate' })).toBe('Right away');
    expect(ruleDeliveryLabel({ emailEnabled: true, emailMode: 'digest', digestCadence: 'weekly' })).toBe('In a weekly summary');
    expect(ruleDeliveryLabel({ emailEnabled: true, emailMode: 'scheduled' })).toBe('On its schedule');
  });
  it('groups by module in first-seen order', () => {
    const groups = groupRulesByModule([
      { code: 'a', module: 'system' }, { code: 'b', module: 'report' }, { code: 'c', module: 'system' },
    ]);
    expect(groups.map((g) => [g.id, g.rules.length])).toEqual([['system', 2], ['report', 1]]);
    expect(groups[1].label).toBe('Reports');
  });
});

describe('templates', () => {
  const tpl = { code: 'x', name: 'X', subject: 'Hi {{recipientName}}', html: '<p>{{message}}</p>', text: '{{ reference }}', placeholders: ['title'] };
  it('finds placeholders in every field', () => {
    expect(templatePlaceholders(tpl).sort()).toEqual(['message', 'recipientName', 'reference', 'title']);
  });
  it('renders sample values and marks unknown ones', () => {
    expect(renderWithSamples('Hi {{recipientName}} {{unknownThing}}')).toBe('Hi Asha Verma [unknownThing]');
  });
  it('tracks unsaved edits', () => {
    const draft = templateDraft(tpl);
    expect(templateChanged(draft, tpl)).toBe(false);
    expect(templateChanged({ ...draft, subject: 'Hello' }, tpl)).toBe(true);
  });
});
