import { describe, expect, it } from 'vitest';
import { PDFDocument, degrees } from 'pdf-lib';
import { FULL, NO_EDIT, applyEdits, dragCrop, editPdfBytes, isEditableFile, isEdited, turnCrop, turnEdit } from './fileEdits.js';
import { pdfLock } from './fileSource.js';

const close = (a, b) => Object.keys(b).forEach((k) => expect(a[k]).toBeCloseTo(b[k], 5));

describe('which files can be edited', () => {
  it('offers photos and PDFs, and nothing else', () => {
    const file = (name, type) => new File(['x'], name, { type });
    for (const [n, t] of [['a.jpg', 'image/jpeg'], ['a.png', 'image/png'], ['a.webp', 'image/webp'], ['a.pdf', 'application/pdf'], ['a.pdf', '']]) {
      expect(isEditableFile(file(n, t))).toBe(true);
    }
    for (const [n, t] of [['a.gif', 'image/gif'], ['a.svg', 'image/svg+xml'], ['a.heic', 'image/heic'], ['a.xlsx', ''], ['a.csv', 'text/csv'], ['a.docx', '']]) {
      expect(isEditableFile(file(n, t))).toBe(false);
    }
  });
});

describe('cropping', () => {
  it('keeps the same part of the picture when it is turned, and undoes itself', () => {
    const crop = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 };
    close(turnCrop(crop, 90), { x: 0.4, y: 0.1, w: 0.4, h: 0.3 });
    close(turnCrop(turnCrop(crop, 90), -90), crop);
    close(turnCrop(crop, 360), crop);
    expect(isEdited(turnEdit(turnEdit(NO_EDIT, 90), -90))).toBe(false);
  });

  it('never leaves the picture or shrinks to nothing', () => {
    close(dragCrop(FULL, 'se', -0.5, -0.25), { x: 0, y: 0, w: 0.5, h: 0.75 });
    close(dragCrop(FULL, 'w', 5, 0), { x: 0.95, y: 0, w: 0.05, h: 1 });
    close(dragCrop({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 }, 'move', 1, -1), { x: 0.5, y: 0, w: 0.5, h: 0.5 });
  });
});

describe('PDFs', () => {
  async function pdf(angle = 0) {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 2; i += 1) doc.addPage([200, 400]).setRotation(degrees(angle));
    return doc.save();
  }
  const pagesOf = async (bytes) =>
    (await PDFDocument.load(bytes)).getPages().map((p) => ({ angle: p.getRotation().angle, ...p.getCropBox() }));

  it('turns and crops only the pages asked for', async () => {
    const [first, second] = await pagesOf(await editPdfBytes(await pdf(), [undefined, { rotate: 0, crop: { x: 0.5, y: 0, w: 0.5, h: 0.25 } }]));
    expect(first).toEqual({ angle: 0, x: 0, y: 0, width: 200, height: 400 });
    // The top right corner; PDF counts from the bottom
    expect(second).toEqual({ angle: 0, x: 100, y: 300, width: 100, height: 100 });
  });

  it('crops what the user sees on a page that is turned, by the file or by the user', async () => {
    const topLeft = { x: 0, y: 0, w: 0.5, h: 0.5 };
    const [already] = await pagesOf(await editPdfBytes(await pdf(90), [{ rotate: 0, crop: topLeft }]));
    const [turned] = await pagesOf(await editPdfBytes(await pdf(), [{ rotate: 90, crop: topLeft }]));
    // Turned clockwise, the corner at the top left is the stored page's bottom left
    const expected = { angle: 90, x: 0, y: 0, width: 100, height: 200 };
    expect(already).toEqual(expected);
    expect(turned).toEqual(expected);
  });

  it('returns the very same file when nothing was changed', async () => {
    const file = new File([await pdf()], 'a.pdf', { type: 'application/pdf' });
    expect(await applyEdits(file, [NO_EDIT, undefined])).toBe(file);
    const edited = await applyEdits(file, [{ rotate: 90, crop: FULL }]);
    expect([edited.name, edited.type]).toEqual(['a.pdf', 'application/pdf']);
  });

  it('leaves signed and protected PDFs alone', () => {
    const lock = (s) => pdfLock(new TextEncoder().encode(s));
    expect(lock('/Type /Sig /ByteRange [0 10 20 30]')).toMatch(/digitally signed/);
    expect(lock('trailer << /Encrypt 5 0 R >>')).toMatch(/protected/);
    expect(lock('trailer << /Root 1 0 R >>')).toBe('');
  });
});
