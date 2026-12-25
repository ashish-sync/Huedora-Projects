/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { __resetOverlayStackForTests } from '../../components/ui/overlayStack.js';
import BuzzPanel from './BuzzPanel.jsx';

const { apiMock, authState } = vi.hoisted(() => ({
  apiMock: vi.fn(),
  authState: {
    user: { id: 'u-me', fullName: 'Local Admin', systemRole: 'Local Admin' },
    isSuperAdmin: () => false,
    can: () => true,
    loading: false,
  },
}));

vi.mock('../../shared/api.js', () => ({
  api: (...args) => apiMock(...args),
}));

vi.mock('../../shared/auth.jsx', () => ({
  useAuth: () => authState,
}));

const SAMPLE_POST = {
  id: 'p-1',
  type: 'post',
  title: '',
  body: 'Ship day update — Camp One is live.',
  author: { id: 'u-1', fullName: 'Asha Rao', designation: 'Ops' },
  likeCount: 2,
  likedByMe: false,
  likedBy: [
    { id: 'u-2', fullName: 'Bob Ops', designation: 'Ops' },
    { id: 'u-3', fullName: 'Cara Lead', designation: 'Lead' },
  ],
  commentCount: 1,
  viewCount: 4,
  createdAt: '2026-11-28T10:00:00.000Z',
  attachments: [
    {
      fileId: 'img-1',
      fileName: 'buzz-preview.gif',
      url: '/api/v1/files/signed?token=gif-token',
    },
  ],
};

const SAMPLE_OWN_POST = {
  id: 'p-own',
  type: 'post',
  title: '',
  body: 'My own Buzz update with room to edit.',
  author: { id: 'u-me', fullName: 'Local Admin', designation: 'Business Head' },
  likeCount: 0,
  likedByMe: false,
  commentCount: 0,
  viewCount: 1,
  createdAt: '2026-11-28T12:00:00.000Z',
  attachments: [],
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

const SAMPLE_POLL = {
  id: 'p-poll',
  type: 'poll',
  title: 'Builder preference',
  body: 'Who is better builder? When it comes to day to day usage house in the heart of Mumbai.',
  author: { id: 'u-me', fullName: 'Local Admin', designation: 'Business Head' },
  likeCount: 0,
  likedByMe: false,
  commentCount: 0,
  viewCount: 0,
  createdAt: '2026-11-28T12:30:00.000Z',
  poll: {
    allowMultiple: false,
    closesAt: '2026-11-29T17:45:00+05:30',
    isClosed: false,
    options: [
      { id: 'o-1', text: 'DLF', votes: 0, percent: 0 },
      { id: 'o-2', text: 'LODHA', votes: 0, percent: 0 },
      { id: 'o-3', text: 'Rustomjee', votes: 0, percent: 0 },
      { id: 'o-4', text: 'Godrej', votes: 0, percent: 0 },
    ],
    totalVotes: 0,
    voterCount: 0,
    myOptionIds: [],
    myOptionId: null,
  },
};

// Generous limit: full panel + dialog flows are slow on a busy CI runner, and a
// timed-out test keeps running and can close the next test's dialog.
describe('BuzzPanel', { timeout: 20000 }, () => {
  beforeEach(() => {
    apiMock.mockReset();
    authState.user = { id: 'u-me', fullName: 'Local Admin', systemRole: 'Local Admin' };
    authState.isSuperAdmin = () => false;
    apiMock.mockImplementation(async (path, options = {}) => {
      const method = String(options.method || 'GET').toUpperCase();
      if (String(path).startsWith('/buzz/feed')) {
        return { data: [SAMPLE_ANNOUNCEMENT, SAMPLE_POLL, SAMPLE_OWN_POST, SAMPLE_POST], meta: { total: 4 } };
      }
      if (String(path).startsWith('/buzz/posts/p-own') && method === 'PATCH') {
        return {
          data: {
            ...SAMPLE_OWN_POST,
            body: options.body?.body || SAMPLE_OWN_POST.body,
            attachments: options.body?.attachments || [],
          },
        };
      }
      if (String(path).startsWith('/buzz/posts/p-own') && method === 'DELETE') {
        return { data: { id: 'p-own', deleted: true } };
      }
      if (String(path).startsWith('/buzz/posts/p-1') && method === 'DELETE') {
        return { data: { id: 'p-1', deleted: true } };
      }
      if (path === '/buzz/posts' && method === 'POST') {
        const anonymous = Boolean(options.body?.isAnonymous);
        return {
          data: {
            id: 'p-new',
            type: options.body?.type || 'post',
            body: options.body?.body || '',
            title: options.body?.title || '',
            author: anonymous
              ? { id: 'u-me', fullName: 'Chhupa Rustam', designation: '', isAnonymous: true }
              : { id: 'u-me', fullName: 'Local Admin', designation: '' },
            isAnonymous: anonymous,
            isMine: true,
            likeCount: 0,
            likedByMe: false,
            commentCount: 0,
            viewCount: 0,
            createdAt: new Date().toISOString(),
            poll:
              options.body?.type === 'poll'
                ? {
                    allowMultiple: options.body.pollMode === 'multiple',
                    closesAt: options.body.pollClosesAt || null,
                    isClosed: false,
                    options: (options.body.pollOptions || []).map((o, i) => ({
                      id: `o-${i}`,
                      text: o.text,
                      votes: 0,
                      percent: 0,
                    })),
                    totalVotes: 0,
                    voterCount: 0,
                    myOptionIds: [],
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
    __resetOverlayStackForTests();
    vi.clearAllMocks();
  });

  it('shows latest feed posts with announcement label and Create menu', async () => {
    const user = userEvent.setup();
    render(<BuzzPanel />);

    expect(await screen.findByRole('region', { name: 'Buzz Box' })).toBeTruthy();
    expect(await screen.findByText('Ship day update — Camp One is live.')).toBeTruthy();
    expect(screen.getByTitle('buzz-preview.gif').className).toContain('tylo-buzz-image--compact');
    expect(screen.getByAltText('buzz-preview.gif').getAttribute('src')).toContain('/api/v1/files/signed?token=gif-token');
    const byline = (prefix) => (_, node) =>
      node?.classList?.contains('tylo-buzz-card__byline')
      && String(node.textContent || '').startsWith(prefix);
    expect(screen.getByText(byline('TYLO Admin created an announcement'))).toBeTruthy();
    expect(screen.getByText(byline('Local Admin created a poll'))).toBeTruthy();
    expect(screen.getByText(byline('Asha Rao created a post'))).toBeTruthy();
    expect(screen.getByText('Offices closed Friday.')).toBeTruthy();
    expect(screen.getByText('Rustomjee')).toBeTruthy();
    expect(screen.getByText('Godrej')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByRole('menuitem', { name: 'Post' })).toBeTruthy();
    expect(await screen.findByRole('menuitem', { name: 'Poll' })).toBeTruthy();
  });

  it('creates a post from the Create dropdown', async () => {
    const user = userEvent.setup();
    render(<BuzzPanel />);
    await screen.findByText('Ship day update — Camp One is live.');

    await user.click(screen.getByRole('button', { name: 'Create' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Post' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: /Attach images/i })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: /Chhupa Rustam/i })).toBeTruthy();
    const textarea = within(dialog).getByLabelText(/What is happening/i);
    await user.type(textarea, 'Hello from Buzz');
    await user.click(within(dialog).getByRole('button', { name: /Publish/i }));

    await waitFor(() => {
      expect(apiMock.mock.calls.some(([path, opts]) => path === '/buzz/posts' && opts?.method === 'POST')).toBe(true);
    });
    expect(await screen.findByText('Hello from Buzz')).toBeTruthy();
  }, 20000);

  it('publishes a Chhupa Rustam anonymous post', async () => {
    const user = userEvent.setup();
    render(<BuzzPanel />);
    await screen.findByText('Ship day update — Camp One is live.');

    await user.click(screen.getByRole('button', { name: 'Create' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Post' }));

    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/What is happening/i), 'Anonymous tip');
    // fireEvent avoids user-event pointer timing flakes on the toggle.
    const chhupaOff = within(dialog).getByRole('button', { name: /Chhupa Rustam/i });
    expect(chhupaOff.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(chhupaOff);
    // Query the toggle globally — avoid brittle dialog remount mid-waitFor.
    await waitFor(() => {
      const chhupaBtn = screen.getByRole('button', { name: /Chhupa Rustam/i });
      expect(chhupaBtn.getAttribute('aria-pressed')).toBe('true');
      expect(chhupaBtn.classList.contains('is-on')).toBe(true);
    });
    await user.click(screen.getByRole('button', { name: /^Publish$/i }));

    await waitFor(() => {
      const createCalls = apiMock.mock.calls.filter(
        ([path, opts]) => path === '/buzz/posts' && String(opts?.method || '').toUpperCase() === 'POST',
      );
      expect(createCalls.length).toBeGreaterThan(0);
      const body = createCalls[createCalls.length - 1]?.[1]?.body;
      expect(body).toEqual(expect.objectContaining({
        type: 'post',
        body: 'Anonymous tip',
        isAnonymous: true,
      }));
    });
    expect(await screen.findByText('Anonymous tip')).toBeTruthy();
    expect(screen.getByText((_, node) =>
      node?.classList?.contains('tylo-buzz-card__byline')
      && String(node.textContent || '').startsWith('Chhupa Rustam created a post'),
    )).toBeTruthy();
  }, 20000);

  it('creates a multiple-select poll with close date and time', async () => {
    const user = userEvent.setup();
    render(<BuzzPanel />);
    await screen.findByText('Ship day update — Camp One is live.');

    await user.click(screen.getByRole('button', { name: 'Create' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Poll' }));

    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Question/i), 'Which tools should we keep?');
    await user.click(within(dialog).getByRole('radio', { name: /^Multiple select$/i }));
    expect(within(dialog).getByText(/Open until/i)).toBeTruthy();
    expect(within(dialog).getByLabelText(/^Date$/i)).toBeTruthy();
    expect(within(dialog).getByLabelText(/^Time$/i)).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: /Publish/i })).toBeTruthy();

    const optionInputs = within(dialog).getAllByPlaceholderText(/Option/i);
    await user.type(optionInputs[0], 'Slack');
    await user.type(optionInputs[1], 'Teams');
    await user.click(within(dialog).getByRole('button', { name: /Publish/i }));

    await waitFor(() => {
      const createCall = apiMock.mock.calls.find(
        ([path, opts]) => path === '/buzz/posts' && opts?.method === 'POST' && opts?.body?.type === 'poll',
      );
      expect(createCall).toBeTruthy();
      expect(createCall[1].body.pollMode).toBe('multiple');
      expect(createCall[1].body.pollClosesAt).toMatch(/T\d{2}:\d{2}:00\+05:30$/);
      expect(createCall[1].body.pollOptions).toEqual([
        { text: 'Slack' },
        { text: 'Teams' },
      ]);
    });
    expect(await screen.findByText('Which tools should we keep?')).toBeTruthy();
  }, 20000);

  it('likes a post and opens comments view', async () => {
    const user = userEvent.setup();
    render(<BuzzPanel />);
    await screen.findByText('Ship day update — Camp One is live.');

    const likeButtons = screen.getAllByRole('button', { name: /Like/i });
    await user.click(likeButtons[likeButtons.length - 1]);
    await waitFor(() => {
      expect(apiMock.mock.calls.some(([path]) => String(path).includes('/like'))).toBe(true);
    });

    const commentButtons = screen.getAllByRole('button', { name: /Comment/i });
    await user.click(commentButtons[commentButtons.length - 1]);
    expect(await screen.findByText('Comments')).toBeTruthy();
    expect(screen.getByPlaceholderText('Write a comment…')).toBeTruthy();

    const viewButtons = screen.getAllByRole('button', { name: /^View$/i });
    await user.click(viewButtons[viewButtons.length - 1]);

    expect(await screen.findByText('Great news')).toBeTruthy();
    expect(screen.getByText('Comments')).toBeTruthy();
    expect(screen.getByLabelText('1 comments')).toBeTruthy();
    expect(screen.getAllByLabelText('5 views').length).toBeGreaterThan(0);
    expect(screen.getByText('Liked by')).toBeTruthy();
    expect(screen.getByText('Cara Lead')).toBeTruthy();
    expect(screen.getAllByText('Bob Ops').length).toBeGreaterThan(0);
  });

  it('opens View once without refetch loop (no flicker)', async () => {
    const user = userEvent.setup();
    render(<BuzzPanel />);
    const card = (await screen.findByText('Ship day update — Camp One is live.')).closest(
      '.tylo-buzz-card',
    );
    await user.click(within(card).getByRole('button', { name: /^View$/i }));
    expect(await screen.findByRole('heading', { name: 'Post' })).toBeTruthy();
    expect(await screen.findByText('Great news')).toBeTruthy();

    await new Promise((r) => setTimeout(r, 150));
    const detailGets = apiMock.mock.calls.filter(([path, opts]) => {
      const method = String(opts?.method || 'GET').toUpperCase();
      return (
        method === 'GET'
        && String(path).startsWith('/buzz/posts/p-1')
        && !String(path).includes('comments')
      );
    });
    // One open → one detail GET (not a parent upsert → effect loop).
    expect(detailGets.length).toBe(1);
  });

  it('lets the author edit and delete their own post', async () => {
    const user = userEvent.setup();
    render(<BuzzPanel />);
    await screen.findByText('My own Buzz update with room to edit.');

    const ownCard = screen.getByText('My own Buzz update with room to edit.').closest('.tylo-buzz-card');
    expect(ownCard).toBeTruthy();
    await user.click(within(ownCard).getByRole('button', { name: 'Post actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Edit post' })).toBeTruthy();
    const textarea = within(dialog).getByLabelText(/What is happening/i);
    await user.clear(textarea);
    await user.type(textarea, 'Edited Buzz update');
    await user.click(within(dialog).getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(
        apiMock.mock.calls.some(
          ([path, opts]) => path === '/buzz/posts/p-own' && opts?.method === 'PATCH',
        ),
      ).toBe(true);
    });
    expect(await screen.findByText('Edited Buzz update')).toBeTruthy();

    const editedCard = screen.getByText('Edited Buzz update').closest('.tylo-buzz-card');
    await user.click(within(editedCard).getByRole('button', { name: 'Post actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const confirm = await screen.findByRole('dialog');
    expect(within(confirm).getByText(/Delete this post/i)).toBeTruthy();
    await user.type(within(confirm).getByLabelText(/Deletion remark/i), 'Removing outdated update');
    await user.click(within(confirm).getByRole('button', { name: /^Delete$/i }));

    await waitFor(() => {
      expect(
        apiMock.mock.calls.some(
          ([path, opts]) => path === '/buzz/posts/p-own'
            && opts?.method === 'DELETE'
            && opts?.body?.deletionReason === 'Removing outdated update',
        ),
      ).toBe(true);
    });
    await waitFor(() => {
      expect(screen.queryByText('Edited Buzz update')).toBeNull();
    });
  });

  it('lets the author delete a poll but not edit it', async () => {
    const user = userEvent.setup();
    render(<BuzzPanel />);
    await screen.findByText(/Who is better builder/i);

    const pollCard = screen.getByText(/Who is better builder/i).closest('.tylo-buzz-card');
    expect(pollCard).toBeTruthy();
    await user.click(within(pollCard).getByRole('button', { name: 'Post actions' }));
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
    expect(await screen.findByRole('menuitem', { name: 'Delete' })).toBeTruthy();
  });

  it('lets Super Admin take down someone else’s post', async () => {
    authState.user = { id: 'u-super', fullName: 'Platform SA', systemRole: 'Super Admin' };
    authState.isSuperAdmin = () => true;
    const user = userEvent.setup();
    render(<BuzzPanel />);
    await screen.findByText('Ship day update — Camp One is live.');

    const menus = screen.getAllByRole('button', { name: 'Post actions' });
    expect(menus.length).toBeGreaterThanOrEqual(1);
    await user.click(menus[menus.length - 1]);
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
    await user.click(await screen.findByRole('menuitem', { name: 'Take down' }));

    const confirm = await screen.findByRole('dialog');
    expect(within(confirm).getByText(/Take down this post/i)).toBeTruthy();
    await user.type(within(confirm).getByLabelText(/Deletion remark/i), 'Policy violation take-down');
    await user.click(within(confirm).getByRole('button', { name: /^Take down$/i }));

    await waitFor(() => {
      expect(
        apiMock.mock.calls.some(
          ([path, opts]) => path === '/buzz/posts/p-1'
            && opts?.method === 'DELETE'
            && opts?.body?.deletionReason === 'Policy violation take-down',
        ),
      ).toBe(true);
    });
  });
});
