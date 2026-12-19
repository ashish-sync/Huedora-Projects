// npm run design:check   lists new design exceptions and how many old ones are left
// npm run design:lower   after a clean-up: saves the smaller numbers, so they can't grow back
import fs from 'node:fs';
import { BASELINE_FILE, countAll, findNew, lowered, readBaseline, totals } from './rules.js';

const now = countAll();
if (process.argv.includes('--create') && !fs.existsSync(BASELINE_FILE)) fs.writeFileSync(BASELINE_FILE, '{}');
const first = process.argv.includes('--create') && fs.readFileSync(BASELINE_FILE, 'utf8') === '{}';
const allowed = first ? now : readBaseline();
const problems = findNew(now, allowed);
console.table({ now: totals(now), allowed: totals(allowed) });
if (problems.length) {
  console.error(`\nNew design exceptions:\n- ${problems.join('\n- ')}`);
  process.exitCode = 1;
} else {
  console.log('No new design exceptions.');
}
if (first || process.argv.includes('--lower')) {
  fs.writeFileSync(BASELINE_FILE, `${JSON.stringify(lowered(now, allowed), null, 1)}\n`);
  console.log('Saved the current numbers as the new limit (they never go up).');
}
