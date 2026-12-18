// Compare two snapshots: node diff.mjs <before> <after> [--noise a,b]
// Elements that differed between the two baseline runs are treated as noise.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = process.env.SNAPSHOT_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.css-snapshots');
const [beforeName, afterName] = process.argv.slice(2);
const noiseArg = process.argv.indexOf('--noise');
const noisePair = noiseArg > 0 ? process.argv[noiseArg + 1].split(',') : null;
const load = (n) => JSON.parse(fs.readFileSync(path.join(dir, `${n}.json`), 'utf8'));

function expand(snap) {
  const out = {};
  for (const [page, data] of Object.entries(snap.pages)) {
    if (data.error) { out[page] = { error: data.error }; continue; }
    const s = data.strings;
    const map = new Map();
    for (const [k, cls, vals, box, pseudo] of data.rows) map.set(s[k], { cls: s[cls], vals: s[vals], box: s[box], pseudo: s[pseudo] });
    out[page] = map;
  }
  return out;
}

const before = load(beforeName);
const props = before.props;
const A = expand(before);
const B = expand(load(afterName));

// Noise: element keys (per page) whose styles/box differ between two baseline runs.
const noise = {};
if (noisePair) {
  const N1 = expand(load(noisePair[0]));
  const N2 = expand(load(noisePair[1]));
  for (const page of Object.keys(N1)) {
    const set = new Set();
    const m1 = N1[page]; const m2 = N2[page];
    if (!(m1 instanceof Map) || !(m2 instanceof Map)) { noise[page] = 'ALL'; continue; }
    for (const [k, v] of m1) {
      const w = m2.get(k);
      if (!w || w.vals !== v.vals || w.box !== v.box || w.pseudo !== v.pseudo) set.add(k);
    }
    for (const k of m2.keys()) if (!m1.has(k)) set.add(k);
    noise[page] = set;
  }
}

let total = 0;
const report = [];
for (const page of Object.keys(A)) {
  const a = A[page]; const b = B[page];
  if (!(a instanceof Map) || !(b instanceof Map)) { report.push(`${page}: capture error`); continue; }
  const nz = noise[page];
  if (nz === 'ALL') continue;
  const diffs = [];
  for (const [k, va] of a) {
    if (nz && nz.has(k)) continue;
    const vb = b.get(k);
    if (!vb) { diffs.push(`  missing ${va.cls} (${k})`); continue; }
    const changes = [];
    if (va.vals !== vb.vals) {
      const x = va.vals.split('\u0001'); const y = vb.vals.split('\u0001');
      props.forEach((p, i) => { if (x[i] !== y[i]) changes.push(`${p}: ${x[i]} → ${y[i]}`); });
    }
    if (va.box !== vb.box) changes.push(`box: ${va.box} → ${vb.box}`);
    if (va.pseudo !== vb.pseudo) changes.push(`pseudo: ${va.pseudo} → ${vb.pseudo}`);
    if (changes.length) diffs.push(`  ${va.cls}  [${k.split('/').slice(-3).join('/')}]\n    ${changes.slice(0, 6).join('\n    ')}`);
  }
  for (const k of b.keys()) if (!a.has(k) && !(nz && nz.has(k))) diffs.push(`  added ${b.get(k).cls}`);
  if (diffs.length) {
    total += diffs.length;
    report.push(`${page}: ${diffs.length} element(s)\n${diffs.slice(0, 15).join('\n')}`);
  }
}
console.log(report.join('\n') || 'NO DIFFERENCES');
console.log(`\nTOTAL changed elements: ${total}`);
