/**
 * Thin the state outlines in src/shared/indiaStatesMap.js for screen use.
 *
 * Borders are cut where states meet and each piece is simplified once, so neighbours keep
 * exactly the same line and no gaps open. Every island and enclave is kept. Small states are
 * thinned less because they are zoomed in further.
 * Run: node scripts/simplify-india-map.mjs   (reads and rewrites the file)
 */
import fs from 'node:fs';

const FILE = new URL('../src/shared/indiaStatesMap.js', import.meta.url);
const src = fs.readFileSync(FILE, 'utf8');
const lines = src.split(/\r?\n/);
const shapes = lines.filter((l) => l.startsWith('  {"key"')).map((l) => JSON.parse(l.trim().replace(/,$/, '')));

const id = (p) => `${p[0]},${p[1]}`;
const parse = (d) =>
  d.split('M').filter(Boolean).map((ring) => {
    const pts = ring.replace(/Z/g, '').split('L').map((p) => p.trim().split(/[ ,]+/).map(Number));
    if (pts.length > 1 && id(pts[0]) === id(pts.at(-1))) pts.pop();
    return pts;
  });

const rings = shapes.map((s) => parse(s.d));
// The most a line may move: tighter for small states.
const slack = shapes.map((s) => Math.min(0.7, Math.max(0.04, Math.min(s.box[2] - s.box[0], s.box[3] - s.box[1]) * 0.014)));

// Which states use each point, and its neighbours along every ring.
const users = new Map();
rings.forEach((list, si) =>
  list.forEach((ring) =>
    ring.forEach((p, i) => {
      const u = users.get(id(p)) || { states: new Set(), near: new Set() };
      u.states.add(si);
      u.near.add(id(ring[(i + 1) % ring.length]));
      u.near.add(id(ring[(i - 1 + ring.length) % ring.length]));
      users.set(id(p), u);
    }),
  ),
);
const setKey = (p) => [...users.get(id(p)).states].sort((a, b) => a - b).join('|');
const isJunction = (p) => users.get(id(p)).near.size > 2;

function offLine(p, a, b) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

function thin(pts, max) {
  if (pts.length < 3) return pts;
  let worst = 0;
  let at = 0;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const d = offLine(pts[i], pts[0], pts.at(-1));
    if (d > worst) [worst, at] = [d, i];
  }
  if (worst <= max) return [pts[0], pts.at(-1)];
  return [...thin(pts.slice(0, at + 1), max).slice(0, -1), ...thin(pts.slice(at), max)];
}

const done = new Map();
/** One piece of border: the same answer whichever side asks, in either direction. */
function thinArc(arc, max) {
  const flip = id(arc[0]) > id(arc.at(-1));
  const run = flip ? [...arc].reverse() : arc;
  const key = run.map(id).join(' ');
  if (!done.has(key)) done.set(key, thin(run, max));
  const out = done.get(key);
  return flip ? [...out].reverse() : out;
}

function thinRing(ring, si) {
  if (ring.length < 8) return ring;
  const cuts = ring.map((p, i) => (isJunction(p) || setKey(p) !== setKey(ring[(i + 1) % ring.length]) || setKey(p) !== setKey(ring[(i - 1 + ring.length) % ring.length]) ? i : -1)).filter((i) => i >= 0);
  // A lone ring has no meeting points: cut it at two far corners, chosen the same way each time.
  if (cuts.length < 2) {
    const first = ring.reduce((best, p, i) => (id(p) < id(ring[best]) ? i : best), 0);
    const far = ring.reduce((best, p, i) => (Math.hypot(p[0] - ring[first][0], p[1] - ring[first][1]) > Math.hypot(ring[best][0] - ring[first][0], ring[best][1] - ring[first][1]) ? i : best), first);
    cuts.splice(0, cuts.length, ...[first, far].sort((a, b) => a - b));
  }
  const out = [];
  cuts.forEach((from, c) => {
    const to = cuts[(c + 1) % cuts.length];
    const arc = [];
    for (let i = from; ; i = (i + 1) % ring.length) {
      arc.push(ring[i]);
      if (i === to && arc.length > 1) break;
    }
    const mid = arc[Math.floor(arc.length / 2)];
    const max = Math.min(slack[si], ...[...users.get(id(mid)).states].map((s) => slack[s]));
    out.push(...thinArc(arc, max).slice(0, -1));
  });
  return out.length >= 3 ? out : ring;
}

let before = 0;
let after = 0;
const next = shapes.map((shape, si) => {
  const thinned = rings[si].map((ring) => {
    const r = thinRing(ring, si);
    before += ring.length;
    after += r.length;
    return r;
  });
  return { ...shape, d: thinned.map((r) => `M${r.map((p) => p.join(' ')).join('L')}Z`).join('') };
});

const shared = [...users.values()].filter((u) => u.states.size > 1).length;
console.log(`points ${before} -> ${after}; shared border points ${shared} of ${users.size}`);
if (process.argv.includes('--check')) process.exit(0);
let i = 0;
fs.writeFileSync(FILE, lines.map((l) => (l.startsWith('  {"key"') ? `  ${JSON.stringify(next[i++])},` : l)).join('\n'));
