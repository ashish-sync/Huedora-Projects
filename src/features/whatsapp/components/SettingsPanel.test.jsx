import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SettingsPanel from './SettingsPanel.jsx';

const show = (settings = {}, props = {}) => {
  const onSave = vi.fn().mockResolvedValue();
  render(<SettingsPanel overview={{ settings: { enabled: true, retentionDays: 180, optOutKeywords: ['stop'], ...settings } }} canManage onSave={onSave} {...props} />);
  return onSave;
};
afterEach(cleanup);

describe('SettingsPanel: Patient Forms on WhatsApp', () => {
  it('asks before allowing them, and stops at once', async () => {
    const user = userEvent.setup();
    const onSave = show();
    await user.click(screen.getByRole('button', { name: 'Allow' }));
    expect(onSave).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Allow Patient Forms' }));
    expect(onSave).toHaveBeenCalledWith({ patientFormsAllowed: true });
    cleanup();
    const stop = show({ patientFormsAllowed: true });
    await user.click(screen.getByRole('button', { name: 'Stop sending' }));
    expect(stop).toHaveBeenCalledWith({ patientFormsAllowed: false });
  });

  it('has no switch for people who cannot manage settings', () => {
    show({}, { canManage: false });
    expect(screen.queryByRole('button', { name: 'Allow' })).toBeNull();
  });
});
