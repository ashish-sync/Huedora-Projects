import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  IMAGE_MAX_BYTES,
  compressFormDataImages,
  compressImageFile,
  installImageUploadLimit,
  needsImageCompression,
} from './imageCompression.js';

function fileOf(size, type, name = 'photo.jpg') {
  return new File([new Uint8Array(size)], name, { type });
}

describe('needsImageCompression', () => {
  it('only flags raster images over 1 MB', () => {
    expect(needsImageCompression(fileOf(IMAGE_MAX_BYTES + 1, 'image/jpeg'))).toBe(true);
    expect(needsImageCompression(fileOf(IMAGE_MAX_BYTES + 1, 'image/png', 'a.png'))).toBe(true);
    expect(needsImageCompression(fileOf(IMAGE_MAX_BYTES, 'image/jpeg'))).toBe(false);
    expect(needsImageCompression(fileOf(IMAGE_MAX_BYTES + 1, 'image/gif', 'a.gif'))).toBe(false);
    expect(needsImageCompression(fileOf(IMAGE_MAX_BYTES + 1, 'image/svg+xml', 'a.svg'))).toBe(false);
    expect(needsImageCompression(fileOf(IMAGE_MAX_BYTES + 1, 'application/pdf', 'a.pdf'))).toBe(false);
    expect(needsImageCompression('not a file')).toBe(false);
  });
});

describe('compressImageFile', () => {
  it('returns small images and non-images unchanged', async () => {
    const small = fileOf(1000, 'image/jpeg');
    const pdf = fileOf(IMAGE_MAX_BYTES * 2, 'application/pdf', 'a.pdf');
    expect(await compressImageFile(small)).toBe(small);
    expect(await compressImageFile(pdf)).toBe(pdf);
  });

  it('never throws: an undecodable image falls back to the original', async () => {
    const broken = fileOf(IMAGE_MAX_BYTES + 10, 'image/jpeg');
    expect(await compressImageFile(broken)).toBe(broken);
  });
});

describe('compressFormDataImages', () => {
  it('returns the same FormData when nothing needs compressing', async () => {
    const fd = new FormData();
    fd.append('note', 'hello');
    fd.append('file', fileOf(1000, 'image/png', 'a.png'));
    expect(await compressFormDataImages(fd)).toBe(fd);
  });

  it('keeps every field, in order, when it rebuilds the FormData', async () => {
    const fd = new FormData();
    fd.append('docType', 'DF');
    fd.append('files', fileOf(IMAGE_MAX_BYTES + 1, 'image/jpeg', 'big.jpg'));
    fd.append('files', fileOf(10, 'application/pdf', 'small.pdf'));
    const out = await compressFormDataImages(fd);
    expect([...out.keys()]).toEqual(['docType', 'files', 'files']);
    expect(out.get('docType')).toBe('DF');
    expect(out.getAll('files').map((f) => f.name)).toEqual(['big.jpg', 'small.pdf']);
  });
});

describe('installImageUploadLimit', () => {
  const realFetch = window.fetch;
  afterEach(() => {
    window.fetch = realFetch;
  });

  it('wraps fetch once and passes non-upload requests straight through', async () => {
    const spy = vi.fn().mockResolvedValue('ok');
    window.fetch = spy;
    const uninstall = installImageUploadLimit();
    const noop = installImageUploadLimit();
    expect(window.fetch).not.toBe(spy);
    const init = { method: 'POST', body: '{"a":1}' };
    expect(await window.fetch('/x', init)).toBe('ok');
    expect(spy).toHaveBeenCalledWith('/x', init);
    noop();
    uninstall();
    expect(window.fetch).toBe(spy);
  });
});
