import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FormShell from './FormShell.jsx';
import { FormGrid, FormSection } from './FormLayout.jsx';

afterEach(() => {
  cleanup();
  document.querySelectorAll('.cd-drawer, .cd-drawer-backdrop, .tylo-form-shell-backdrop').forEach((node) => {
    node.remove();
  });
});

describe('FormShell', () => {
  it('renders wide drawer with header, body, and footer actions', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { unmount } = render(
      <FormShell
        variant="wide-drawer"
        open
        onClose={onClose}
        title="Add record"
        kicker="New Record"
        footer={<button type="button">Save</button>}
      >
        <FormSection title="Details">
          <FormGrid>
            <label>
              Name
              <input aria-label="Name" />
            </label>
          </FormGrid>
        </FormSection>
      </FormShell>,
    );

    expect(screen.getByRole('heading', { name: 'Add record' })).toBeTruthy();
    expect(screen.getByText('New Record')).toBeTruthy();
    expect(screen.getByText('Details')).toBeTruthy();
    expect(screen.getByLabelText('Name')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
    unmount();
  });

  it('renders full-page surface without portal chrome', () => {
    render(
      <FormShell variant="page" title="Settings" kicker="Organisation">
        <p>Page body</p>
      </FormShell>,
    );
    expect(screen.getByText('Settings')).toBeTruthy();
    expect(screen.getByText('Page body')).toBeTruthy();
    expect(document.querySelector('.tylo-form-shell--page')).toBeTruthy();
    expect(document.querySelector('.cd-drawer')).toBeNull();
  });

  it('renders standard modal presentation', () => {
    render(
      <FormShell variant="modal" open title="Confirm details" kicker="Process" onClose={() => {}}>
        <p>Modal body</p>
      </FormShell>,
    );
    expect(screen.getByText('Confirm details')).toBeTruthy();
    expect(screen.getByText('Modal body')).toBeTruthy();
    expect(document.querySelector('.tylo-form-shell--modal')).toBeTruthy();
  });
});
