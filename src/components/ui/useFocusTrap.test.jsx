import { useRef, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import useFocusTrap, { pickInitialFocus } from './useFocusTrap.js';

function Harness({ preferField = true }) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef(null);
  useFocusTrap(panelRef, open, { preferField });
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      {open ? (
        <div ref={panelRef} role="dialog" tabIndex={-1} aria-label="Test">
          <button type="button" aria-label="Close" onClick={() => setOpen(false)}>
            x
          </button>
          <input aria-label="Name" />
          <button type="button">Save</button>
        </div>
      ) : null}
    </div>
  );
}

describe('useFocusTrap', () => {
  afterEach(cleanup);

  it('moves focus to the first field when the panel opens', async () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Name')));
  });

  it('starts on the first control for confirmations', async () => {
    render(<Harness preferField={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' })));
  });

  it('keeps Tab inside the panel', async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const save = screen.getByRole('button', { name: 'Save' });
    const close = screen.getByRole('button', { name: 'Close' });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Name')));

    save.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close);

    close.focus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(save);
  });

  it('puts focus back on the opener when the panel closes', async () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    opener.focus();
    fireEvent.click(opener);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Name')));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(document.activeElement).toBe(opener);
  });

  it('falls back to the panel when it has no controls', () => {
    const panel = document.createElement('div');
    panel.innerHTML = '<p>Only text</p>';
    expect(pickInitialFocus(panel)).toBe(panel);
  });
});
