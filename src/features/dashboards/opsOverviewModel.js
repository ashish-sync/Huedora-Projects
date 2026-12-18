/** Turns the overview API payload into what the Operations Dashboard shows. */

export function formatQty(n) {
  return Number(n || 0).toLocaleString('en-IN');
}

export function formatPct(n) {
  return `${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;
}

const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export function formatInr(n) {
  return INR.format(Number(n) || 0);
}

/** Headline rupees: full below one lakh, then L / Cr. */
export function formatInrCompact(n) {
  const value = Number(n) || 0;
  const size = Math.abs(value);
  const short = (x) => x.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  // From 99,99,500 the lakh figure would round to "100 L", so switch to crore.
  if (size >= 9999500) return `₹${short(value / 1e7)} Cr`;
  if (size >= 1e5) return `₹${short(value / 1e5)} L`;
  return formatInr(value);
}

/**
 * Change against the previous equal-length period.
 * @param {'up'|'down'|'none'} better which direction is good
 * @param {'pct'|'points'} kind relative change, or percentage points for rates
 */
export function describeChange(current, previous, { better = 'none', kind = 'pct' } = {}) {
  if (previous == null || current == null) return null;
  const now = Number(current) || 0;
  const before = Number(previous) || 0;
  if (kind === 'pct' && before === 0 && now !== 0) {
    return { direction: 'flat', tone: 'neutral', text: 'None before' };
  }
  const raw = kind === 'points' ? now - before : ((now - before) / (Math.abs(before) || 1)) * 100;
  const rounded = Math.round(raw * 10) / 10;
  if (rounded === 0) return { direction: 'flat', tone: 'neutral', text: 'No change' };
  const direction = rounded > 0 ? 'up' : 'down';
  const tone = better === 'none' ? 'neutral' : direction === better ? 'good' : 'bad';
  const size = Math.abs(rounded).toLocaleString('en-IN', { maximumFractionDigits: 1 });
  return { direction, tone, text: kind === 'points' ? `${size} pts` : `${size}%` };
}

/** Items someone should follow up, most serious first. Only non-zero ones are listed. */
export function buildAttention(modules = {}) {
  const { campOne, financeOne, verificationOne, assetOne, movementOne } = modules;
  const asset = (status) => assetOne?.statuses?.find((row) => row.status === status);
  const condition = (key) => verificationOne?.conditions?.find((row) => row.key === key);
  const closing = movementOne?.closingBalance;

  return [
    { id: 'danger', module: 'verificationOne', tone: 'critical', label: 'Assets in Danger condition', row: condition('DANGER') },
    { id: 'lost', module: 'assetOne', tone: 'critical', label: 'Assets lost or stolen', row: asset('Lost/Stolen') },
    { id: 'untraceable', module: 'assetOne', tone: 'critical', label: 'Assets untraceable', row: asset('Untraceable') },
    {
      id: 'outstanding',
      module: 'financeOne',
      tone: 'warning',
      label: 'Client invoices not fully paid',
      row: financeOne?.outstanding,
      detail: financeOne?.outstanding ? formatInr(financeOne.outstanding.value) : '',
    },
    {
      id: 'irregular',
      module: 'campOne',
      tone: 'warning',
      label: 'Camps with irregular punctuality',
      row: campOne?.punctuality?.find((row) => row.key === 'Irregular'),
    },
    { id: 'caution', module: 'verificationOne', tone: 'warning', label: 'Assets in Caution condition', row: condition('CAUTION') },
    {
      id: 'stock',
      module: 'movementOne',
      tone: 'warning',
      label: 'More units sent out than received',
      row: closing?.qty < 0 ? { ...closing, qty: Math.abs(closing.qty) } : null,
    },
    { id: 'repairs', module: 'assetOne', tone: 'info', label: 'Assets under repair', row: asset('Under Repairs') },
    {
      id: 'chargeability',
      module: 'campOne',
      tone: 'info',
      label: 'Camps with chargeability pending',
      row: campOne?.chargeability?.find((row) => row.key === 'Pending'),
    },
  ]
    .filter((item) => Number(item.row?.qty) > 0)
    .map(({ row, ...item }) => ({ ...item, qty: row.qty, href: row.href }));
}

/** Whole-number axis steps from zero up to at least `max`. */
export function axisTicks(max) {
  const top = Math.max(1, Number(max) || 0);
  const rough = top / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough));
  const ticks = [0];
  while (ticks.at(-1) < top) ticks.push(ticks.at(-1) + step);
  return ticks;
}
