/**
 * Design rules that can be counted. Existing exceptions are listed per file in baseline.json;
 * a file may never have more than its number there, and a new file may have none.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const BASELINE_FILE = path.join(ROOT, 'scripts/design-check/baseline.json');

export const RULES = {
  fontSize: {
    files: 'css',
    fix: 'Use a text size from src/styles/tokens/typography.css, e.g. var(--text-body-sm-size).',
    pattern: /font-size\s*:\s*(?!\s*(?:var\(|inherit|[\d.]+em\b|0(?![\d.])))[^;}]+/g,
  },
  color: {
    files: 'css',
    fix: 'Use a colour from src/styles/tokens/colors.css, e.g. var(--color-text-primary). Fixed colours break dark mode.',
    pattern: /:[^;{}]*#[0-9a-f]{3,8}\b[^;{}]*/gi,
  },
  important: {
    files: 'css',
    fix: 'Avoid !important: change the rule that sets the style instead.',
    pattern: /!\s*important/g,
  },
  breakpoint: {
    files: 'css',
    fix: 'Use a standard screen width in @media: 560, 640, 768, 1024 or 1280 (or one less for max-width), 1440 for laptop mode, 1600 or 1920 for large screens. See src/styles/tokens/layout.css.',
    pattern:
      /@media[^{]*?\b(?:min|max)-width\s*:\s*(?!(?:559|560|561|639|640|641|767|768|769|1023|1024|1025|1279|1280|1281|1439|1440|1600|1920)px)\d+(?:\.\d+)?px/g,
  },
  table: {
    files: 'jsx',
    fix: 'Use the standard table: src/components/ui/DataTable.jsx.',
    pattern: /<table\b/g,
  },
  inlineText: {
    files: 'jsx',
    fix: 'Do not set text size or colour in style={{}}. Use a shared component or a token in CSS.',
    pattern: /\bfontSize\s*:|\bcolor\s*:\s*['"]#/g,
  },
  iconSymbol: {
    files: 'jsx',
    fix: 'Use an icon from lucide-react, not a text symbol or emoji. For Close use src/components/ui/CloseButton.jsx.',
    pattern: /(?:>|['"`]|^)\s*[×✕✓✔⋯⋮↻🔒✨📋⏳🔍]\s*(?=<|['"`]|$)|^\s*\+ [A-Z]|(?:>|^)\s*← ?[A-Z]|[A-Za-z] →\s*(?:<|$)/gmu,
  },
  inlineSvg: {
    files: 'jsx',
    fix: 'Use an icon from lucide-react instead of drawing one.',
    pattern: /<svg\b/g,
  },
  actionIcon: {
    files: 'jsx',
    fix: 'One action, one icon: Edit Pencil, Delete Trash2, View Eye, Download Download, Approve Check, Refuse or Reject X, Restore RotateCcw.',
    pattern:
      /label: '(?:Edit\b[^']*',\s*icon: (?!Pencil\b)|Delete\b[^']*',\s*icon: (?!Trash2\b)|View',\s*icon: (?!Eye\b)|Download\b[^']*',\s*icon: (?!Download\b)|Approve\b[^']*',\s*icon: (?!Check\b)|(?:Refuse|Reject)\b[^']*',\s*icon: (?!X\b)|Restore\b[^']*',\s*icon: (?!RotateCcw\b))/g,
  },
};

// Where the standard values and the standard table live
const ALLOWED = [/^src\/styles\/tokens\//, /^src\/components\/ui\/DataTable\.jsx$/, /\.test\.jsx?$/];

const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '');

/** How often one file breaks each rule. Rules it does not break are left out. */
export function countIn(file, text) {
  if (ALLOWED.some((re) => re.test(file))) return {};
  const kind = path.extname(file).slice(1);
  const clean = stripComments(text);
  const counts = {};
  for (const [name, rule] of Object.entries(RULES)) {
    const n = rule.files === kind ? (clean.match(rule.pattern) || []).length : 0;
    if (n) counts[name] = n;
  }
  return counts;
}

/** @returns {Record<string, Record<string, number>>} file → rule → count, for the whole app */
export function countAll() {
  const result = {};
  const names = fs.readdirSync(path.join(ROOT, 'src'), { recursive: true }).map((n) => `src/${n.replaceAll('\\', '/')}`);
  for (const file of names.filter((n) => /\.(css|jsx)$/.test(n)).sort()) {
    const counts = countIn(file, fs.readFileSync(path.join(ROOT, file), 'utf8'));
    if (Object.keys(counts).length) result[file] = counts;
  }
  return result;
}

export const readBaseline = () => JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8'));

/** Every file that breaks a rule more often than it is allowed to, as a message to act on. */
export function findNew(now, allowed) {
  const problems = [];
  for (const [file, counts] of Object.entries(now)) {
    for (const [rule, n] of Object.entries(counts)) {
      const max = allowed[file]?.[rule] || 0;
      if (n > max) problems.push(`${file}: ${rule} ${n}, allowed ${max}. ${RULES[rule].fix}`);
    }
  }
  return problems;
}

/** The baseline after a clean-up: numbers may only go down. */
export function lowered(now, allowed) {
  const next = {};
  for (const [file, counts] of Object.entries(allowed)) {
    const kept = Object.entries(counts)
      .map(([rule, max]) => [rule, Math.min(max, now[file]?.[rule] || 0)])
      .filter(([, n]) => n > 0);
    if (kept.length) next[file] = Object.fromEntries(kept);
  }
  return next;
}

export function totals(counts) {
  const sum = Object.fromEntries(Object.keys(RULES).map((r) => [r, 0]));
  for (const file of Object.values(counts)) for (const [rule, n] of Object.entries(file)) sum[rule] += n;
  return sum;
}
