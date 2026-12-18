/** @vitest-environment jsdom */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { __resetOverlayStackForTests } from '../../../components/ui/overlayStack.js';
import { __resetGiphyForTests } from './giphy.js';
import { insertAtCaret } from './insertAtCaret.js';
import { STICKER_CATEGORIES } from './stickers.js';
import BuzzPanel from '../BuzzPanel.jsx';

const { apiMock } = vi.hoisted(() => ({ apiMock: vi.fn() }));
vi.mock('../../../shared/api.js', () => ({ api: (...args) => apiMock(...args) }));
vi.mock('../../../shared/auth.jsx', () => ({
  useAuth: () => ({ user: { id: 'u-me', fullName: 'Me' }, isSuperAdmin: () => false, can: () => true }),
}));
// The real picker is heavy in jsdom; these tests cover what we do with the chosen emoji
vi.mock('./EmojiTab.jsx', () => ({
  default: ({ onSelect }) => <button type="button" onClick={() => onSelect('🎉')}>party emoji</button>,
}));

const GIPHY_ROW = {
  id: 'gif1',
  title: 'Great work',
  images: {
    fixed_height: { url: 'https://media1.giphy.com/media/gif1/200.gif?cid=1', webp: 'https://media1.giphy.com/media/gif1/200.webp?cid=1', width: '300', height: '200' },
    fixed_width: { webp: 'https://media1.giphy.com/media/gif1/200w.webp?cid=1', width: '200', height: '133' },
    fixed_height_still: { url: 'https://media1.giphy.com/media/gif1/200_s.gif?cid=1' },
  },
};
const GIF_MEDIA = {
  kind: 'gif',
  id: 'gif1',
  url: 'https://media1.giphy.com/media/gif1/200.webp?cid=1',
  stillUrl: 'https://media1.giphy.com/media/gif1/200_s.gif?cid=1',
  title: 'Great work',
  width: 300,
  height: 200,
};

const base = { title: '', author: { id: 'u-me', fullName: 'Me' }, isMine: true, attachments: [], createdAt: '2026-12-01T10:00:00.000Z' };
let feed;
let giphyKey;
let giphyFetch;

const created = () => apiMock.mock.calls.find(([p, o]) => p === '/buzz/posts' && o?.method === 'POST')?.[1].body;
const giphyUrls = () => giphyFetch.mock.calls.map(([url]) => new URL(url));

async function openComposer(kind) {
  render(<BuzzPanel />);
  await waitFor(() => expect(screen.queryByText('Loading feed…')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Create' }));
  fireEvent.click(screen.getByRole('menuitem', { name: kind }));
  return within(await screen.findByRole('dialog'));
}

beforeEach(() => {
  feed = [];
  giphyKey = 'test-key';
  __resetGiphyForTests();
  __resetOverlayStackForTests();
  apiMock.mockReset();
  apiMock.mockImplementation(async (url, options = {}) => {
    if (url.startsWith('/buzz/feed')) return { data: feed };
    if (url === '/buzz/media-config') return { data: { giphyApiKey: giphyKey || null } };
    return { data: { ...base, id: 'new', type: 'post', ...options.body } };
  });
  giphyFetch = vi.fn(async () => new Response(JSON.stringify({ data: [GIPHY_ROW], pagination: { total_count: 1 } })));
  vi.stubGlobal('fetch', giphyFetch);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('sticker library', () => {
  it('has artwork for every sticker and no duplicate ids', () => {
    const ids = STICKER_CATEGORIES.flatMap((c) => c.stickers.map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
    const files = fs.readdirSync(path.resolve('public/stickers/buzz')).map((f) => f.replace('.svg', ''));
    expect(files.sort()).toEqual([...ids].sort());
  });
});

describe('insertAtCaret', () => {
  it('inserts at the caret, replaces a selection, and never cuts an emoji to fit', () => {
    expect(insertAtCaret('ab', '🎉', { start: 1, end: 1 })).toEqual({ value: 'a🎉b', caret: 3 });
    expect(insertAtCaret('abc', '🎉', { start: 1, end: 3 }).value).toBe('a🎉');
    expect(insertAtCaret('abc', '🎉', { start: 3, end: 3, maxLength: 4 })).toBeNull();
  });
});

describe('Buzz composer media', () => {
  it('publishes a post that is only a sticker', async () => {
    const dialog = await openComposer('Post');
    fireEvent.click(dialog.getByRole('button', { name: 'Stickers' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Thanks' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Shukriya' }));
    expect(dialog.getByAltText('Sticker: Shukriya')).toBeTruthy();
    expect(dialog.queryByRole('region', { name: /Emoji, stickers/ })).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(created()?.media).toEqual({ kind: 'sticker', id: 'shukriya' }));
    expect(await screen.findByAltText('Sticker: Shukriya')).toBeTruthy();
  });

  it('puts emoji at the caret, in the poll option typed in last', async () => {
    const dialog = await openComposer('Poll');
    const question = dialog.getByLabelText('Question');
    fireEvent.change(question, { target: { value: 'Party?' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Emoji' }));
    const emoji = await dialog.findByRole('button', { name: 'party emoji' });
    fireEvent.focus(question);
    question.setSelectionRange(5, 5);
    fireEvent.click(emoji);
    expect(question.value).toBe('Party🎉?');

    const option = dialog.getByPlaceholderText('Option 2');
    fireEvent.change(option, { target: { value: 'Yes' } });
    fireEvent.focus(option);
    option.setSelectionRange(3, 3);
    fireEvent.click(emoji);
    expect(option.value).toBe('Yes🎉');
    expect(question.value).toBe('Party🎉?');
  });

  it('searches GIPHY from the browser after a pause and publishes the GIF with a poll', async () => {
    const dialog = await openComposer('Poll');
    fireEvent.change(dialog.getByLabelText('Question'), { target: { value: 'Who won?' } });
    fireEvent.change(dialog.getByPlaceholderText('Option 1'), { target: { value: 'A' } });
    fireEvent.change(dialog.getByPlaceholderText('Option 2'), { target: { value: 'B' } });
    fireEvent.click(dialog.getByRole('button', { name: 'GIFs' }));
    expect(dialog.getByText('Powered by GIPHY')).toBeTruthy();
    await dialog.findByRole('button', { name: 'Great work' });

    const search = dialog.getByLabelText('Search GIFs');
    for (const text of ['we', 'well', 'well done']) fireEvent.change(search, { target: { value: text } });
    await waitFor(() => expect(giphyFetch).toHaveBeenCalledTimes(2));
    const [trending, found] = giphyUrls();
    expect(trending.origin + trending.pathname).toBe('https://api.giphy.com/v1/gifs/trending');
    expect(found.pathname).toBe('/v1/gifs/search');
    expect(Object.fromEntries(found.searchParams)).toMatchObject({ q: 'well done', rating: 'g', api_key: 'test-key' });

    fireEvent.click(await dialog.findByRole('button', { name: 'Great work' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(created()?.media).toEqual(GIF_MEDIA));
    expect(created().type).toBe('poll');
  });

  it('explains a missing key, a used-up limit, and recovers on retry', async () => {
    giphyKey = '';
    const dialog = await openComposer('Post');
    fireEvent.click(dialog.getByRole('button', { name: 'GIFs' }));
    expect((await dialog.findByRole('alert')).textContent).toContain('not set up yet');
    expect(giphyFetch).not.toHaveBeenCalled();

    giphyKey = 'added-later';
    giphyFetch.mockResolvedValueOnce(new Response('{}', { status: 429 }));
    fireEvent.click(dialog.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(dialog.getByRole('alert').textContent).toContain('busy right now'));
    fireEvent.click(dialog.getByRole('button', { name: 'Try again' }));
    expect(await dialog.findByRole('button', { name: 'Great work' })).toBeTruthy();
  });

  it('Escape closes the picker first and the window second', async () => {
    const dialog = await openComposer('Post');
    fireEvent.click(dialog.getByRole('button', { name: 'Stickers' }));
    fireEvent.keyDown(dialog.getByRole('button', { name: 'Congrats!' }), { key: 'Escape' });
    expect(dialog.queryByRole('button', { name: 'Thanks' })).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(dialog.getByLabelText('What is happening?'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('Buzz feed media', () => {
  it('shows media, copes with old posts and broken or unknown items, and can remove media on edit', async () => {
    feed = [
      { ...base, id: 'old', type: 'post', body: 'Old post' },
      { ...base, id: 'gif', type: 'post', body: 'GIF post', media: GIF_MEDIA },
      { ...base, id: 'odd', type: 'post', body: 'Odd post', media: { kind: 'sticker', id: 'not-here' } },
    ];
    render(<BuzzPanel />);
    const card = (text) => within(screen.getByText(text).closest('li'));
    await screen.findByText('Old post');
    expect(card('Old post').queryByRole('img')).toBeNull();
    expect(card('Odd post').queryByRole('img')).toBeNull();
    expect(card('GIF post').getByAltText('GIF: Great work').getAttribute('src')).toBe(GIF_MEDIA.url);

    fireEvent.click(card('GIF post').getByRole('button', { name: 'Post actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: 'Remove GIF' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      const patch = apiMock.mock.calls.find(([, o]) => o?.method === 'PATCH');
      expect(patch?.[1].body.media).toBeNull();
    });

    feed = [{ ...base, id: 'gif', type: 'post', body: 'GIF post', media: GIF_MEDIA }];
    cleanup();
    render(<BuzzPanel />);
    fireEvent.error(await screen.findByAltText('GIF: Great work'));
    expect(screen.getByText('This GIF is no longer available.')).toBeTruthy();
  });
});
