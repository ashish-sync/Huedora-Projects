import { describe, expect, it } from 'vitest';
import { parseEmailCentreTab, deliveryStatusTone, triggerLevelTone } from './tabs.js';

describe('emailCentre tabs helpers', () => {
  it('parses known tabs and defaults to overview', () => {
    expect(parseEmailCentreTab('deliveries')).toBe('deliveries');
    expect(parseEmailCentreTab('TEMPLATES')).toBe('templates');
    expect(parseEmailCentreTab('')).toBe('overview');
    expect(parseEmailCentreTab('nope')).toBe('overview');
  });

  it('maps delivery and trigger tones', () => {
    expect(deliveryStatusTone('failed')).toBe('danger');
    expect(deliveryStatusTone('queued')).toBe('warn');
    expect(triggerLevelTone('critical')).toBe('danger');
    expect(triggerLevelTone('routine')).toBe('neutral');
  });
});
