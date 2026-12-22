/**
 * PostCSS: no screen text smaller than 11px.
 *
 * Laptop screens (1024–1439px) set the root size to 90% (styles/foundations/compact.css), so a
 * small rem size such as 0.6875rem became 9.9px. This rewrites every font-size below 0.764rem
 * (which would drop under 11px at 90%) to max(<size>, 11px). On large screens most of these are
 * unchanged; sizes already below 11px at full size are raised to 11px.
 *
 * Left alone: px sizes (printed documents use px on purpose), print styles, and the printed
 * finance documents listed below. See docs/css-architecture.md, "Laptop screens".
 */
const MIN_PX = 11;
const COMPACT_ROOT_PX = 14.4; // 90% of 16px
const LIMIT_REM = MIN_PX / COMPACT_ROOT_PX;

const PRINTED_DOCUMENTS = [
  /finance[\\/]invoiceGenerator[\\/]/,
  /finance[\\/]builder[\\/]export-invoice\.css$/,
  /finance[\\/]purchaseOrder[\\/]/,
  /finance[\\/]deliveryChallan[\\/]/,
  /finance[\\/]documentGenerator[\\/]/,
];

const REM_VALUE = /^(\d*\.?\d+)rem$/;

function insidePrint(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === 'atrule' && p.name === 'media' && /\bprint\b/.test(p.params)) return true;
  }
  return false;
}

export function minTextSizeValue(value) {
  const match = REM_VALUE.exec(String(value).trim());
  if (!match) return null;
  const rem = Number(match[1]);
  if (!(rem > 0) || rem >= LIMIT_REM) return null;
  return `max(${match[1]}rem, ${MIN_PX}px)`;
}

export default function minTextSize() {
  return {
    postcssPlugin: 'tylo-min-text-size',
    Declaration: {
      'font-size'(decl) {
        const file = decl.source?.input?.file || '';
        if (PRINTED_DOCUMENTS.some((re) => re.test(file))) return;
        if (insidePrint(decl)) return;
        const next = minTextSizeValue(decl.value);
        if (next) decl.value = next;
      },
    },
  };
}
minTextSize.postcss = true;
