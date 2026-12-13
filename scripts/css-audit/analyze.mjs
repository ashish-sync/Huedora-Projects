// Static CSS audit (read-only). node analyze.mjs [--json]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const FE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(FE, 'package.json'));
const postcss = require('postcss');
const selectorParser = require('postcss-selector-parser');

const walk = (d, ext, out = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, ext, out);
    else if (ext.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
};
const cssFiles = walk(path.join(FE, 'src'), ['.css']);
const srcFiles = walk(path.join(FE, 'src'), ['.js', '.jsx', '.ts', '.tsx']).filter((f) => !/\.test\./.test(f));
const htmlFiles = [path.join(FE, 'index.html')].filter(fs.existsSync);
const BE = process.env.SERVER_SRC || path.resolve(FE, '../Huedora-Projects-Server/src');
const libDirs = ['docx-preview', 'html2pdf.js', 'lucide-react', 'qrcode.react', 'react-select'].map((d) => path.join(FE, 'node_modules', d, 'dist'));
const libFiles = libDirs.filter(fs.existsSync).flatMap((d) => walk(d, ['.js', '.mjs', '.cjs'])).filter((f) => fs.statSync(f).size < 3e6);
const beFiles = walk(BE, ['.js', '.html', '.hbs', '.ejs']).filter((f) => !/\.test\./.test(f));
const sourceText = [...srcFiles, ...htmlFiles, ...beFiles, ...libFiles].map((f) => fs.readFileSync(f, 'utf8')).join('\n');
// Classes seen in the live DOM during the baseline snapshot (runtime ground truth).
const runtimeClasses = new Set();
for (const snap of fs.existsSync(path.join(FE, '.css-snapshots')) ? fs.readdirSync(path.join(FE, '.css-snapshots')).filter((n) => n.endsWith('.json')) : []) {
  const fp = path.join(FE, '.css-snapshots', snap);
  if (!fs.existsSync(fp)) continue;
  for (const pg of Object.values(JSON.parse(fs.readFileSync(fp, 'utf8')).pages)) {
    for (const str of pg.strings || []) if (/^[a-z0-9-]+\./.test(str)) str.split('.').slice(1).forEach((c) => c && runtimeClasses.add(c));
  }
}
const runtimeMisses = new Set();

// Which css files are imported anywhere?
const importedCss = new Set();
for (const f of [...srcFiles, ...cssFiles]) {
  const t = fs.readFileSync(f, 'utf8');
  for (const m of t.matchAll(/(?:import\s+|@import\s+(?:url\()?)['"]([^'"]+\.css)['"]/g)) {
    importedCss.add(path.resolve(path.dirname(f), m[1]));
  }
}

const stripFnArgs = (sel) => {
  // Classes inside :not()/:is()/:where() do not have to exist for the selector to match.
  let out = ''; let i = 0;
  while (i < sel.length) {
    const m = /^:(not|is|where|matches|-webkit-any|-moz-any)\(/.exec(sel.slice(i));
    if (m) {
      let depth = 0; let j = i + m[0].length - 1;
      for (; j < sel.length; j += 1) { if (sel[j] === '(') depth += 1; else if (sel[j] === ')') { depth -= 1; if (depth === 0) break; } }
      i = j + 1; continue;
    }
    out += sel[i]; i += 1;
  }
  return out;
};
const ctxOf = (node) => {
  const parts = [];
  for (let p = node.parent; p && p.type !== 'root'; p = p.parent) if (p.type === 'atrule') parts.unshift(`@${p.name} ${p.params}`);
  return parts.join(' > ');
};
const norm = (s) => s.replace(/\s+/g, ' ').trim();

const classUsed = new Map();
function isClassUsed(cls) {
  if (classUsed.has(cls)) return classUsed.get(cls);
  let used = sourceText.includes(cls);
  // BEM element/modifier of a block used anywhere (react-select classNamePrefix etc.).
  if (!used && cls.includes('__')) {
    const block = cls.slice(0, cls.indexOf('__'));
    if (new RegExp(`['"\`]${block}['"\`]`).test(sourceText)) used = true;
  }
  if (!used) {
    // dynamic class names: prefix followed by a template/concat, e.g. `tone-${x}` or 'tone-' + x
    const segs = cls.split(/(?<=[-_])/);
    for (let i = segs.length - 1; i > 0 && !used; i -= 1) {
      const prefix = segs.slice(0, i).join('');
      if (prefix.length < 3) break;
      const re = new RegExp(`${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\$\\{|['"\`]\\s*\\+|['"\`]\\s*\\]|['"\`]\\s*,)`);
      if (re.test(sourceText)) used = true;
    }
  }
  if (!used && runtimeClasses.has(cls)) { runtimeMisses.add(cls); used = true; }
  classUsed.set(cls, used);
  return used;
}

function specificity(sel) {
  let a = 0; let b = 0; let c = 0;
  selectorParser((root) => {
    root.walk((n) => {
      if (n.type === 'id') a += 1;
      else if (n.type === 'class' || n.type === 'attribute' || (n.type === 'pseudo' && !n.value.startsWith('::') && !/^:(not|is|where|has)$/.test(n.value))) b += 1;
      else if (n.type === 'tag' || (n.type === 'pseudo' && n.value.startsWith('::'))) c += 1;
    });
  }).processSync(sel);
  return [a, b, c];
}

const totals = { files: 0, lines: 0, rules: 0, decls: 0, important: 0, hex: 0, emptyRules: 0, dupRulesInFile: 0, dupIdenticalDecls: 0, dupDifferentDecls: 0, unusedRules: 0, highSpecificity: 0, idSelectors: 0 };
const perFile = [];
const examples = { dupRules: [], unused: [], highSpec: [], dupDifferent: [] };
const selectorFiles = new Map();
const hexCounts = new Map();
const fontSizes = new Map();
const radii = new Map();
const shadows = new Map();
const zIndex = new Map();
const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);

for (const file of cssFiles) {
  const rel = path.relative(FE, file);
  const css = fs.readFileSync(file, 'utf8');
  const root = postcss.parse(css, { from: file });
  const stat = { file: rel, lines: css.split('\n').length, rules: 0, important: 0, hex: 0, dupRules: 0, unused: 0, imported: importedCss.has(file) };
  const seen = new Map();
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes/.test(rule.parent.name)) return;
    stat.rules += 1;
    const decls = rule.nodes.filter((n) => n.type === 'decl');
    if (!rule.nodes.length) totals.emptyRules += 1;
    const sig = `${ctxOf(rule)}|${norm(rule.selector)}|${decls.map((d) => `${d.prop}:${norm(d.value)}${d.important ? '!' : ''}`).join(';')}`;
    if (decls.length && seen.has(sig)) {
      stat.dupRules += 1;
      if (examples.dupRules.length < 12) examples.dupRules.push(`${rel}:${seen.get(sig)} & ${rule.source.start.line}  ${norm(rule.selector).slice(0, 80)}`);
    } else seen.set(sig, rule.source.start.line);
    const props = new Map();
    for (const d of decls) {
      totals.decls += 1;
      if (d.important) stat.important += 1;
      const hexes = d.value.match(/#[0-9a-fA-F]{3,8}\b/g);
      if (hexes) { stat.hex += hexes.length; hexes.forEach((h) => bump(hexCounts, h.toLowerCase())); }
      if (d.prop === 'font-size') bump(fontSizes, d.value);
      if (d.prop === 'border-radius') bump(radii, d.value);
      if (d.prop === 'box-shadow') bump(shadows, norm(d.value));
      if (d.prop === 'z-index') bump(zIndex, d.value);
      if (props.has(d.prop)) {
        const prev = props.get(d.prop);
        if (norm(prev.value) === norm(d.value) && prev.important === d.important) totals.dupIdenticalDecls += 1;
        else {
          totals.dupDifferentDecls += 1;
          if (examples.dupDifferent.length < 8) examples.dupDifferent.push(`${rel}:${d.source.start.line} ${d.prop}: ${prev.value} → ${d.value}`);
        }
      }
      props.set(d.prop, d);
    }
    // unused: every selector in the list references at least one class nowhere in source
    const sels = rule.selectors || [];
    const allUnused = sels.length && sels.every((s) => {
      const classes = [...stripFnArgs(s.replace(/\[[^\]]*\]/g, '')).matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]);
      return classes.some((c) => !isClassUsed(c));
    });
    if (allUnused) {
      stat.unused += 1;
      if (examples.unused.length < 25) examples.unused.push(`${rel}:${rule.source.start.line} ${norm(rule.selector).slice(0, 90)}`);
    }
    for (const s of sels) {
      const [a, b] = specificity(s);
      if (a) totals.idSelectors += 1;
      if (b >= 5) {
        totals.highSpecificity += 1;
        if (examples.highSpec.length < 10) examples.highSpec.push(`${rel}:${rule.source.start.line} (${b} classes) ${norm(s).slice(0, 110)}`);
      }
      const key = norm(s);
      if (!selectorFiles.has(key)) selectorFiles.set(key, new Set());
      selectorFiles.get(key).add(rel);
    }
  });
  totals.files += 1; totals.lines += stat.lines; totals.rules += stat.rules; totals.important += stat.important;
  totals.hex += stat.hex; totals.dupRulesInFile += stat.dupRules; totals.unusedRules += stat.unused;
  perFile.push(stat);
}

const crossFile = [...selectorFiles].filter(([, f]) => f.size >= 3).sort((a, b) => b[1].size - a[1].size);
const top = (m, n = 12) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ×${v}`).join(', ');

console.log('TOTALS', JSON.stringify(totals));
console.log(`RUNTIME classes seen: ${runtimeClasses.size}; heuristic would have wrongly called unused: ${[...runtimeMisses].join(', ') || 'none'}`);
console.log('\nNOT IMPORTED ANYWHERE:', perFile.filter((f) => !f.imported).map((f) => f.file).join(', ') || 'none');
console.log('\nPER FILE (lines / rules / !important / hex / dup rules / unused rules):');
for (const f of perFile.sort((a, b) => b.lines - a.lines)) console.log(`  ${f.file}  ${f.lines} / ${f.rules} / ${f.important} / ${f.hex} / ${f.dupRules} / ${f.unused}`);
console.log(`\nDISTINCT hex colours: ${hexCounts.size}; top: ${top(hexCounts)}`);
console.log(`DISTINCT font-size values: ${fontSizes.size}; top: ${top(fontSizes)}`);
console.log(`DISTINCT border-radius values: ${radii.size}; top: ${top(radii)}`);
console.log(`DISTINCT box-shadow values: ${shadows.size}`);
console.log(`DISTINCT z-index values: ${zIndex.size}; top: ${top(zIndex, 20)}`);
console.log(`\nSELECTORS DEFINED IN 3+ FILES: ${crossFile.length}; e.g. ${crossFile.slice(0, 8).map(([s, f]) => `${s} (${f.size})`).join(' | ')}`);
console.log('\nEXAMPLES dup rules:\n  ' + examples.dupRules.join('\n  '));
console.log('\nEXAMPLES conflicting duplicate declarations in one rule:\n  ' + examples.dupDifferent.join('\n  '));
console.log('\nEXAMPLES unused rules:\n  ' + examples.unused.join('\n  '));
console.log('\nEXAMPLES high specificity:\n  ' + examples.highSpec.join('\n  '));
