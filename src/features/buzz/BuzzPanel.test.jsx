/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import BuzzPanel from './BuzzPanel.jsx';

const { apiMock } = vi.hoisted(() => ({
  apiMock: vi.fn(),
}));

vi.mock('../../shared/api.js', () => ({
  api: (...args) => apiMock(...args),
}));

const SAMPLE_POST = {
  id: 'p-1',
  type: 'post',
  title: '',
  body: 'Ship day update — Camp One is live.',
  author: { id: 'u-1', fullName: 'Asha Rao', designation: 'Ops' },
  likeCount: 2,
  likedByMe: false,
  commentCount: 1,
  viewCount: 4,
  createdAt: '2026-11-28T10:00:00.000Z',
};

const SAMPLE_ANNOUNCEMENT = {
  id: 'p-ann',
  type: 'announcement',
  title: 'Holiday notice',
  body: 'Offices closed Friday.',
  author: { id: 'u-admin', fullName: 'TYLO Admin', designation: 'Leadership' },
  likeCount: 0,
  likedByMe: false,
  commentCount: 0,
  viewCount: 12,
  createdAt: '2026-11-28T09:00:00.000Z',
};

describe('BuzzPanel', () => {
  beforeEach(() => {
    apiMock.mockReset();
    apiMock.mockImplementation(async (path, options = {}) => {
      const method = String(options.method || 'GET').toUpperCase();
      if (String(path).startsWith('/buzz/feed')) {
        return { data: [SAMPLE_ANNOUNCEMENT, SAMPLE_POST], meta: { total: 2 } };
      }
      if (path === '/buzz/posts' && method === 'POST') {
        return {
          data: {
            id: 'p-new',
            type: options.body?.type || 'post',
            body: options.body?.body || '',
            title: options.body?.title || '',
            author: { id: 'u-me', fullName: 'Local Admin', designation: '' },
            likeCount: 0,
            likedByMe: false,
            commentCount: 0,
            viewCount: 0,
            createdAt: new Date().toISOString(),
            poll:
              options.body?.type === 'poll'
                ? {
                    options: (options.body.pollOptions || []).map((o, i) => ({
                      id: `o-${i}`,
                      text: o.text,
                      votes: 0,
                      percent: 0,
                    })),
                    totalVotes: 0,
                    myOptionId: null,
                  }
                : undefined,
          },
        };
      }
      if (String(path).includes('/like') && method === 'POST') {
        return { data: { ...SAMPLE_POST, likeCount: 3, likedByMe: true } };
      }
      if (String(path).startsWith('/buzz/posts/p-1') && method === 'GET' && !String(path).includes('comments')) {
        return { data: { ...SAMPLE_POST, viewCount: 5 } };
      }
      if (String(path).endsWith('/comments') && method === 'GET') {
        return {
          data: [
            {
              id: 'c-1',
              postId: 'p-1',
              body: 'Great news',
              author: { id: 'u-2', fullName: 'Bob Ops', designation: 'Ops' },
              createdAt: '2026-11-28T11:00:00.000Z',
            },
          ],
        };
      }
      if (String(path).endsWith('/comments') && method === 'POST') {
        return {
          data: {
            id: 'c-2',
            postId: 'p-1',
            body: options.body?.body || '',
            author: { id: 'u-me', fullName: 'Local Admin', designation: '' },
            createdAt: new Date().toISOString(),
          },
          post: { ...SAMPLE_POST, commentCount: 2, viewCount: 5 },
        };
      }
      throw new Error(`Unexpected path: ${method} ${path}`);
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows latest feed posts with announcement label and Create menu', async () => {
    const user = userEvent.setup();
    render(<BuzzPanel />);

    expect(await screen.findByRole('region', { name: 'Buzz' })).toBeTruthy();
    expect(await screen.findByText('Ship day update — Camp One is live.')).toBeTruthy();
    expect(screen.getByText('Announcement')).toBeTruthy();
    expect(screen.getByText('Offices closed Friday.')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Create/i }));
    expect(screen.getByRole('menuitem', { name: 'Post' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Poll' })).toBeTruthy();
  });

  it('creates a post from the Create dropdown', async () => {
    const user = userEvent.setup();
    render(<BuzzPanel />);
    await screen.findByText('Ship day update — Camp One is live.');

    await user.click(screen.getByRole('button', { name: /Create/i }));
    await user.click(screen.getByRole('menuitem', { name: 'Post' }));

    const dialog = await screen.findByRole('dialog');
    const textarea = within(dialog).getByLabelText(/What is happening/i);
    await user.type(textarea, 'Hello from Buzz');
    await user.click(within(dialog).getByRole('button', { name: /Publish/i }));

    await waitFor(() => {
      expect(apiMock.mock.calls.some(([path, opts]) => path === '/buzz/posts' && opts?.method === 'POST')).toBe(true);
    });
    expect(await screen.findByText('Hello from Buzz')).toBeTruthy();
  });

  it('likes a post and opens comments view', async () => {
    const user = userEvent.setup();
    render(<BuzzPanel />);
    await screen.findByText('Ship day update — Camp One is live.');

    const likeButtons = screen.getAllByRole('button', { name: 'Like' });
    await user.click(likeButtons[likeButtons.length - 1]);
    await waitFor(() => {
      expect(apiMock.mock.calls.some(([path]) => String(path).includes('/like'))).toBe(true);
    });

    const viewButtons = screen.getAllByRole('button', { name: /^View$/i });
    await user.click(viewButtons[viewButtons.length - 1]);

    expect(await screen.findByText('Great news')).toBeTruthy();
    expect(screen.getByText('Comments')).toBeTruthy();
  });
});
