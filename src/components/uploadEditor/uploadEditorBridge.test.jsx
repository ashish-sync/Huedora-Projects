import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { editUploadFiles, installUploadEditor, registerUploadEditor } from './uploadEditorBridge.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const photo = new File(['a'], 'photo.jpg', { type: 'image/jpeg' });
const edited = new File(['b'], 'photo.jpg', { type: 'image/jpeg' });
const sheet = new File(['c'], 'list.csv', { type: 'text/csv' });

let root;
let uninstall;
let unregister;
let open;
let chosen; // files each input holds: jsdom has no DataTransfer
beforeEach(() => {
  chosen = new WeakMap();
  vi.stubGlobal('DataTransfer', class {
    files = [];
    items = { add: (f) => this.files.push(f) };
  });
  open = vi.fn();
  unregister = registerUploadEditor(open);
  uninstall = installUploadEditor();
  const box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  uninstall();
  unregister();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

async function show(onFiles, props = {}) {
  await act(async () => root.render(<input type="file" multiple {...props} onChange={(e) => onFiles([...e.target.files])} />));
  const input = document.querySelector('input');
  Object.defineProperty(input, 'files', { get: () => chosen.get(input) || [], configurable: true, set: (v) => { chosen.set(input, v); } });
  return async (files) => {
    chosen.set(input, files);
    await act(async () => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 0));
    });
    return input;
  };
}

describe('picking a file', () => {
  it('gives the screen the edited file, once', async () => {
    const got = vi.fn();
    open.mockResolvedValue([edited, sheet]);
    await (await show(got))([photo, sheet]);
    expect(open).toHaveBeenCalledWith([photo, sheet]);
    expect(got.mock.calls).toEqual([[[edited, sheet]]]);
  });

  it('tells the screen nothing when cancelled, and keeps the earlier file', async () => {
    const got = vi.fn();
    const pick = await show(got);
    open.mockResolvedValueOnce([edited]).mockResolvedValueOnce(null);
    await pick([photo]);
    const input = await pick([photo]);
    expect(got).toHaveBeenCalledTimes(1);
    expect([...input.files]).toEqual([edited]);
  });

  it('does not step in for spreadsheets or where editing is off', async () => {
    const got = vi.fn();
    await (await show(got))([sheet]);
    await (await show(got, { 'data-no-edit': true }))([photo]);
    expect(open).not.toHaveBeenCalled();
    expect(got.mock.calls).toEqual([[[sheet]], [[photo]]]);
  });

  it('uses the file as it is when the editor cannot open', async () => {
    const got = vi.fn();
    open.mockRejectedValue(new Error('offline'));
    await (await show(got))([photo]);
    expect(got).toHaveBeenCalledWith([photo]);
    open.mockResolvedValue([edited]);
    expect(await editUploadFiles([photo])).toEqual([edited]);
  });
});
