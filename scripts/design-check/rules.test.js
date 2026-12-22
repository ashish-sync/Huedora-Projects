import { describe, expect, it } from 'vitest';
import { countAll, countIn, findNew, lowered, readBaseline } from './rules.js';

describe('design rules', () => {
  it('the app has no new off-standard sizes, colours, overrides or hand-built tables', () => {
    expect(findNew(countAll(), readBaseline())).toEqual([]);
  });

  it('counts fixed values and ignores standard ones and comments', () => {
    const css = `
      /* font-size: 11px; color: #fff; */
      .a { font-size: 0.72rem; color: #64748b !important; }
      .b { font-size: var(--text-body-size); color: var(--color-text-primary); }
      .c { font-size: inherit }
      #add { margin: 0 }`;
    expect(countIn('src/x.css', css)).toEqual({ fontSize: 1, color: 1, important: 1 });
    expect(countIn('src/styles/tokens/colors.css', css)).toEqual({});
    expect(countIn('src/x.jsx', '<table className="y"><td style={{ fontSize: 11 }} /></table>')).toEqual({
      table: 1,
      inlineText: 1,
    });
  });

  it('finds text symbols, drawn icons and the wrong icon for an action', () => {
    const bad = `<button>×</button>
      + Add row
      <svg viewBox="0 0 1 1" />
      { label: 'Edit', icon: Eye }, { label: 'Delete', icon: X }`;
    expect(countIn('src/x.jsx', bad)).toEqual({ iconSymbol: 2, inlineSvg: 1, actionIcon: 2 });
    const good = `<CloseButton onClick={close} /> 2 × 3
      { label: 'Edit', icon: Pencil }, { label: 'Delete row', icon: Trash2 }, { label: 'Refuse', icon: X }`;
    expect(countIn('src/x.jsx', good)).toEqual({});
  });

  it('allows only the standard screen widths in media queries', () => {
    const css = `
      @media (max-width: 900px) { .a { gap: 0 } }
      @media (min-width: 721px) and (max-width: 1100px) { .b { gap: 0 } }
      @media (max-width: 1023px) { .c { gap: 0 } }
      @media (min-width: 768px) and (max-width: 1279px) { .d { gap: 0 } }
      @media (min-width: 1024px) and (max-width: 1439px) and (pointer: fine) { .e { gap: 0 } }
      .f { max-width: 900px }`;
    expect(countIn('src/x.css', css)).toEqual({ breakpoint: 2 });
  });

  it('allows old exceptions, and nothing on top of them', () => {
    const allowed = { 'a.css': { fontSize: 2 } };
    expect(findNew({ 'a.css': { fontSize: 2 } }, allowed)).toEqual([]);
    expect(findNew({ 'a.css': { fontSize: 3 } }, allowed)).toHaveLength(1);
    expect(findNew({ 'new.css': { fontSize: 1 } }, allowed)).toHaveLength(1);
  });

  it('only ever lowers the limits', () => {
    const allowed = { 'a.css': { fontSize: 2, color: 1 }, 'gone.css': { color: 4 } };
    expect(lowered({ 'a.css': { fontSize: 1, color: 9 }, 'b.css': { color: 1 } }, allowed)).toEqual({
      'a.css': { fontSize: 1, color: 1 },
    });
  });
});
