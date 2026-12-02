import { describe, expect, it, vi, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProgramCampRequestLink } from './ProgramCampRequestLink.jsx';

const mintRequestFormLink = vi.fn();

vi.mock('../campOpsApi.js', () => ({
  clientMasterApi: {
    mintRequestFormLink: (...args) => mintRequestFormLink(...args),
  },
}));

afterEach(() => {
  cleanup();
  mintRequestFormLink.mockReset();
  vi.unstubAllGlobals();
});

describe('ProgramCampRequestLink', () => {
  it('does not mint until Program Configuration is saved', async () => {
    const user = userEvent.setup();
    render(<ProgramCampRequestLink persisted={false} recordId="" />);
    const button = screen.getByRole('button', { name: /copy form link/i });
    expect(button.disabled).toBe(true);
    await user.click(button);
    expect(mintRequestFormLink).not.toHaveBeenCalled();
  });

  it('copies the stable program form url without replacing it', async () => {
    const user = userEvent.setup();
    mintRequestFormLink.mockResolvedValue({
      data: {
        data: {
          url: 'https://qa.example/c/abc123',
          path: '/c/abc123',
          token: 'abc123',
          reused: true,
        },
      },
    });
    const writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    // jsdom / local Vite origin must not override the configured QA share URL.
    vi.stubGlobal('location', { ...window.location, origin: 'http://localhost:3000' });

    render(<ProgramCampRequestLink persisted recordId="master-1" programActive />);
    await user.click(screen.getByRole('button', { name: /copy form link/i }));

    expect(mintRequestFormLink).toHaveBeenCalledWith('master-1', { replace: false });
    expect(writeText).toHaveBeenCalledWith('https://qa.example/c/abc123');
    expect(writeText).not.toHaveBeenCalledWith('http://localhost:3000/c/abc123');
    expect((await screen.findByRole('button', { name: /link copied/i })).textContent).toMatch(/link copied/i);
  });

  it('can deliberately replace the final program form link', async () => {
    const user = userEvent.setup();
    mintRequestFormLink.mockResolvedValue({
      data: {
        data: {
          url: 'https://qa.example/c/new456',
          path: '/c/new456',
          token: 'new456',
          replaced: true,
        },
      },
    });
    const writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    vi.stubGlobal('location', { ...window.location, origin: 'http://localhost:3000' });

    render(<ProgramCampRequestLink persisted recordId="master-1" programActive />);
    await user.click(screen.getByRole('button', { name: /^replace link$/i }));
    const dialog = await screen.findByRole('dialog');
    await user.click(dialog.querySelector('.btn.danger'));

    expect(mintRequestFormLink).toHaveBeenCalledWith('master-1', { replace: true });
    expect(writeText).toHaveBeenCalledWith('https://qa.example/c/new456');
    expect(writeText).not.toHaveBeenCalledWith('http://localhost:3000/c/new456');
  });

  it('falls back to browser origin only when server url is a comma-joined allowlist', async () => {
    const user = userEvent.setup();
    mintRequestFormLink.mockResolvedValue({
      data: {
        data: {
          url: 'http://localhost:3000,https://qa.example/c/abc123',
          path: '/c/abc123',
          token: 'abc123',
        },
      },
    });
    const writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    vi.stubGlobal('location', { ...window.location, origin: 'https://qa.example' });

    render(<ProgramCampRequestLink persisted recordId="master-1" programActive />);
    await user.click(screen.getByRole('button', { name: /copy form link/i }));

    expect(writeText).toHaveBeenCalledWith('https://qa.example/c/abc123');
  });
});
