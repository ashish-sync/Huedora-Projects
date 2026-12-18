/**
 * Lets people crop and rotate images and PDFs before they are uploaded, everywhere in the app.
 *
 * A file input's "change" is held back until the editor is done; then the input holds the final
 * files and "change" is sent again, so no upload screen needs its own code. Opt out with
 * data-no-edit on the input or anything around it (e.g. GPS selfies, whose photo is evidence).
 * Files dropped onto a screen don't go through an input: that screen calls editUploadFiles().
 */
import { isEditableFile } from './fileEdits.js';

let openEditor = null;
let queue = Promise.resolve();

/** The editor on screen registers itself here. Returns a function that takes it away again. */
export function registerUploadEditor(open) {
  openEditor = open;
  return () => {
    if (openEditor === open) openEditor = null;
  };
}

/**
 * Offer crop and rotate for the images and PDFs in a list. Other files pass straight through.
 * @returns {Promise<File[]|null>} the files to use, in the same order; null when the user cancels
 */
export function editUploadFiles(files) {
  const list = Array.from(files || []);
  if (!openEditor || !list.some(isEditableFile)) return Promise.resolve(list);
  // One window at a time; if the editor can't open, the files are used as they are
  const run = queue.then(() => (openEditor ? openEditor(list) : list)).catch(() => list);
  queue = run;
  return run;
}

function setFiles(input, files) {
  const data = new DataTransfer();
  files.forEach((f) => data.items.add(f));
  input.files = data.files;
}

export function installUploadEditor(target = window) {
  const released = new WeakSet();
  const lastFiles = new WeakMap();

  async function onChange(event) {
    const input = event.target;
    if (released.has(event) || !openEditor || typeof DataTransfer === 'undefined') return;
    if (!(input instanceof HTMLInputElement) || input.type !== 'file' || input.closest('[data-no-edit]')) return;
    const picked = Array.from(input.files || []);
    if (!picked.some(isEditableFile)) {
      lastFiles.delete(input);
      return;
    }
    event.stopImmediatePropagation();
    const result = await editUploadFiles(picked);
    if (!input.isConnected) return;
    if (!result) {
      // Cancelled: back to what was chosen before, as if the picker had never been opened
      setFiles(input, lastFiles.get(input) || []);
      return;
    }
    if (result.some((f, i) => f !== picked[i])) setFiles(input, result);
    const again = new Event('change', { bubbles: true });
    released.add(again);
    input.dispatchEvent(again);
    // Screens that upload at once also clear the input; then there is nothing to go back to
    if (input.files?.length) lastFiles.set(input, result);
    else lastFiles.delete(input);
  }

  target.addEventListener('change', onChange, true);
  return () => target.removeEventListener('change', onChange, true);
}
