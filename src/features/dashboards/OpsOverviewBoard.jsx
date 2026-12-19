import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight, ArrowUpRight, ChevronRight, CircleAlert, CircleCheck, Info, Minus, RefreshCw, TriangleAlert,
} from 'lucide-react';
import DateInput from '../../components/ui/DateInput.jsx';
import { EmptyState } from '../../components/ui/PageShell.jsx';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import { formatDateRangeLabel, formatTime } from '../../shared/dateFormat.js';
import CampTrendChart from './CampTrendChart.jsx';
import { BarBreakdown, Panel, SplitBreakdown } from './opsDashboardParts.jsx';
import {
  buildAttention, describeChange, formatInr, formatInrCompact, formatPct, formatQty,
} from './opsOverviewModel.js';

const MODULE_OPTIONS = [
  { id: '', label: 'All modules' },
  { id: 'campOne', label: 'Camp One' },
  { id: 'financeOne', label: 'Finance One' },
  { id: 'movementOne', label: 'Movement One' },
  { id: 'assetOne', label: 'Asset One' },
  { id: 'verificationOne', label: 'Verification One' },
  { id: 'masterOne', label: 'Master One' },
];

/** Colour follows the meaning, so each name keeps its colour in every period. */
const TONES = {
  Chargeable: 'good',
  'Non-Chargeable': 'bad',
  Consistent: 'good',
  Variable: 'warn',
  Irregular: 'bad',
  SAFE: 'good',
  CAUTION: 'warn',
  DANGER: 'bad',
  Cancelled: 'muted',
  Pending: 'idle',
};

const ATTENTION_ICONS = { critical: CircleAlert, warning: TriangleAlert, info: Info };
const CHANGE_ICONS = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus };
const CHANGE_WORDS = { up: 'Up', down: 'Down', flat: '' };

function plural(n, one, many = `${one}s`) {
  return `${formatQty(n)} ${Number(n) === 1 ? one : many}`;
}

function toParts(rows = []) {
  return rows.map((row) => ({
    key: row.key,
    label: row.label,
    qty: row.qty || 0,
    pct: row.pct ?? row.pctQty,
    href: row.href,
    tone: TONES[row.key] || 'idle',
    detail: row.value != null ? formatInr(row.value) : '',
  }));
}

function Headline({ label, value, title, href, change, note }) {
  const Icon = change ? CHANGE_ICONS[change.direction] : null;
  const body = (
    <>
      <span className="opx-kpi__label">{label}</span>
      <span className="opx-kpi__value" title={title}>{value}</span>
      <span className="opx-kpi__foot">
        {change ? (
          <span className={`opx-change is-${change.tone}`}>
            <Icon size={14} role="img" aria-label={CHANGE_WORDS[change.direction] || undefined} />
            {change.text}
          </span>
        ) : null}
        <span>{note}</span>
      </span>
    </>
  );
  return href
    ? <Link to={href} className="opx-kpi is-link">{body}</Link>
    : <div className="opx-kpi">{body}</div>;
}

function buildHeadlines(modules, comparison) {
  const { campOne, financeOne, masterOne } = modules;
  const prev = comparison || {};
  const noDates = Boolean(masterOne?.requiresDateRange);
  return [
    {
      id: 'camps',
      module: 'campOne',
      label: 'Camps',
      value: formatQty(campOne?.eligibleTotal),
      href: campOne?.href,
      change: describeChange(campOne?.eligibleTotal, prev.camps, { better: 'up' }),
      note: 'including cancelled',
    },
    {
      id: 'cancellation-rate',
      module: 'campOne',
      label: 'Cancellation rate',
      value: formatPct(campOne?.cancellation?.ratePct),
      href: campOne?.cancellation?.href,
      change: describeChange(campOne?.cancellation?.ratePct, prev.cancellationRatePct, { better: 'down', kind: 'points' }),
      note: `${formatQty(campOne?.cancellation?.cancelledTotal)} cancelled`,
    },
    {
      id: 'revenue',
      module: 'financeOne',
      label: 'Revenue',
      value: formatInrCompact(financeOne?.revenue?.value),
      title: formatInr(financeOne?.revenue?.value),
      href: financeOne?.revenue?.href,
      change: describeChange(financeOne?.revenue?.value, prev.revenue, { better: 'up' }),
      note: plural(financeOne?.revenue?.qty, 'invoice'),
    },
    {
      id: 'cost',
      module: 'financeOne',
      label: 'Cost',
      value: formatInrCompact(financeOne?.cost?.value),
      title: formatInr(financeOne?.cost?.value),
      href: financeOne?.cost?.href,
      change: describeChange(financeOne?.cost?.value, prev.cost),
      note: plural(financeOne?.cost?.qty, 'expense'),
    },
    {
      id: 'outstanding',
      module: 'financeOne',
      label: 'Outstanding today',
      value: formatInrCompact(financeOne?.outstanding?.value),
      title: formatInr(financeOne?.outstanding?.value),
      href: financeOne?.outstanding?.href,
      note: plural(financeOne?.outstanding?.qty, 'open invoice'),
    },
    {
      id: 'new-hcws',
      module: 'masterOne',
      label: 'New healthcare workers',
      value: noDates ? '-' : formatQty(masterOne?.newHcws?.qty),
      href: noDates ? '' : masterOne?.newHcws?.href,
      change: noDates ? null : describeChange(masterOne?.newHcws?.qty, prev.newHcws, { better: 'up' }),
      note: noDates ? 'pick dates to count' : 'added',
    },
  ];
}

function Toolbar({
  from, to, preset, presets, onFrom, onTo, onPreset, module, onModule, loading, onRefresh, generatedAt,
}) {
  const updated = generatedAt ? `Updated ${formatTime(generatedAt)}` : '';
  return (
    <section className="opx-toolbar" aria-label="Reporting period">
      <div className="opx-toolbar__row">
        <div className="opx-presets" role="group" aria-label="Quick ranges">
          {(presets || []).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={preset === item.id}
              className={preset === item.id ? 'is-active' : ''}
              onClick={() => onPreset(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="opx-toolbar__fields">
          <label className="opx-field">
            <span>From</span>
            <DateInput hideLabel aria-label="Date From" value={from || ''} max={to || undefined} onChange={onFrom} />
          </label>
          <label className="opx-field">
            <span>To</span>
            <DateInput hideLabel aria-label="Date To" value={to || ''} min={from || undefined} onChange={onTo} />
          </label>
          <label className="opx-field opx-field--module">
            <span>Module</span>
            <select value={module} onChange={(e) => onModule(e.target.value)} aria-label="Module">
              {MODULE_OPTIONS.map((item) => <option key={item.id || 'all'} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <div className="opx-refresh">
            <button
              type="button"
              className="btn secondary"
              disabled={loading}
              onClick={onRefresh}
              aria-label={loading ? 'Refreshing' : 'Refresh'}
              title={updated ? `Refresh. ${updated}` : 'Refresh'}
            >
              <RefreshCw size={15} aria-hidden="true" className={loading ? 'is-spinning' : ''} />
              <span className="opx-refresh__text">Refresh</span>
            </button>
            {updated ? <span className="opx-refresh__time">{updated}</span> : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function AttentionPanel({ items }) {
  return (
    <Panel title="Needs attention" subtitle="Open an item to see its records" className="is-third">
      {items.length ? (
        <ul className="opx-attention">
          {items.map((item) => {
            const Icon = ATTENTION_ICONS[item.tone];
            return (
              <li key={item.id}>
                <Link to={item.href} className={`is-${item.tone}`}>
                  <Icon size={17} aria-hidden="true" />
                  <span>
                    {item.label}
                    {item.detail ? <small>{item.detail}</small> : null}
                  </span>
                  <strong>{formatQty(item.qty)}</strong>
                  <ChevronRight size={15} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="opx-empty"><CircleCheck size={18} aria-hidden="true" /> Nothing needs attention.</p>
      )}
    </Panel>
  );
}

function OverviewContent({ data, showValue, module }) {
  const [trendTable, setTrendTable] = useState(false);
  const { modules, comparison } = data;
  const { campOne, financeOne, movementOne, assetOne, verificationOne, masterOne } = modules;
  const show = (id) => !module || module === id;

  const headlines = buildHeadlines(modules, comparison).filter((item) => show(item.module));
  const attention = buildAttention(modules).filter((item) => show(item.module));
  const cancellation = campOne?.cancellation || {};
  const eligible = cancellation.eligibleTotal || 0;
  const notCancelled = Math.max(0, eligible - (cancellation.cancelledTotal || 0));

  const money = (key, label, row, detail) => ({
    key, label, detail, size: row?.value || 0, value: formatInr(row?.value), href: row?.href,
  });
  const stock = (key, label, row) => ({
    key, label, detail: formatInr(row?.value), size: row?.qty || 0, value: formatQty(row?.qty), href: row?.href,
  });

  return (
    <>
      {headlines.length ? (
        <div className="opx-kpis" role="group" aria-label="Headline figures">
          {headlines.map(({ id, label, value, title, href, change, note }) => (
            <Headline key={id} {...{ label, value, title, href, change, note }} />
          ))}
        </div>
      ) : null}
      {headlines.length && comparison ? (
        <p className="opx-note opx-note--compare">
          Arrows compare with the previous {comparison.days === 1 ? 'day' : `${comparison.days} days`}
          {' '}({formatDateRangeLabel(comparison.from, comparison.to)}).
        </p>
      ) : null}

      <div className={`opx-grid${module ? ' opx-grid--one-module' : ''}`}>
        {show('campOne') ? (
          <Panel
            title="Camp activity"
            subtitle={`Camps per ${campOne?.trend?.unit || 'day'}, by camp date`}
            className="is-two-thirds"
            action={campOne?.trend?.points?.length ? (
              <button type="button" className="opx-text-btn" onClick={() => setTrendTable((v) => !v)}>
                {trendTable ? 'Show chart' : 'Show table'}
              </button>
            ) : null}
          >
            <CampTrendChart key={`${data.from}-${data.to}`} trend={campOne?.trend} asTable={trendTable} />
          </Panel>
        ) : null}
        <AttentionPanel items={attention} />

        {show('campOne') ? (
          <>
            <Panel title="Chargeability" subtitle="Camp One" className="is-third">
              <SplitBreakdown parts={toParts(campOne?.chargeability)} />
            </Panel>
            <Panel title="Punctuality" subtitle="Camp One" className="is-third">
              <SplitBreakdown parts={toParts(campOne?.punctuality)} />
            </Panel>
            <Panel title="Cancellation" subtitle="Camp One" className="is-third">
              <SplitBreakdown
                parts={[
                  { key: 'tylo', label: 'Cancelled by Tylo', tone: 'bad', ...cancellation.byTylo },
                  { key: 'client', label: 'Cancelled by Client', tone: 'warn', ...cancellation.byClient },
                  {
                    key: 'kept',
                    label: 'Not cancelled',
                    tone: 'good',
                    qty: notCancelled,
                    pct: eligible ? (notCancelled / eligible) * 100 : 0,
                  },
                ]}
              />
            </Panel>
          </>
        ) : null}

        {show('financeOne') ? (
          <Panel title="Finance One" subtitle="Client invoices and expenses" className="is-half">
            <BarBreakdown
              rows={[
                money('revenue', 'Revenue', financeOne?.revenue, plural(financeOne?.revenue?.qty, 'invoice')),
                money('cost', 'Cost', financeOne?.cost, plural(financeOne?.cost?.qty, 'expense')),
                money('outstanding', 'Outstanding', financeOne?.outstanding, plural(financeOne?.outstanding?.qty, 'open invoice')),
              ]}
            />
            <p className="opx-note">
              Outstanding covers every open invoice, whatever dates you pick
              {financeOne?.outstanding?.creditsApplied
                ? `, after ${formatInr(financeOne.outstanding.creditsApplied)} of credit notes` : ''}.
            </p>
          </Panel>
        ) : null}
        {show('movementOne') ? (
          <Panel title="Movement One" subtitle="Units and value, all warehouses combined" className="is-half">
            <BarBreakdown
              rows={[
                stock('inward', 'Inward', movementOne?.inward),
                stock('outward', 'Outward', movementOne?.outward),
                stock('closing', 'Closing balance', movementOne?.closingBalance),
              ]}
            />
            <p className="opx-note">Closing balance is inward minus outward for the dates you pick.</p>
          </Panel>
        ) : null}

        {show('assetOne') ? (
          <Panel
            title="Asset One"
            subtitle={assetOne?.totalQty != null ? `${plural(assetOne.totalQty, 'asset')}, status as of today` : 'Status as of today'}
            className="is-third"
          >
            <BarBreakdown
              rows={(assetOne?.statuses || []).map((row) => ({
                key: row.status,
                label: row.status,
                detail: [showValue && row.value != null ? formatInr(row.value) : '', formatPct(row.pctQty)]
                  .filter(Boolean).join(' · '),
                size: row.qty || 0,
                value: formatQty(row.qty),
                href: row.href,
              }))}
            />
          </Panel>
        ) : null}
        {show('verificationOne') ? (
          <Panel title="Verification One" subtitle="Asset condition" className="is-third">
            <SplitBreakdown parts={toParts(verificationOne?.conditions)} />
          </Panel>
        ) : null}
        {show('masterOne') ? (
          <Panel title="Master One" subtitle="Healthcare workers" className="is-third">
            <BarBreakdown
              max={100}
              rows={[
                ...(masterOne?.requiresDateRange ? [] : [
                  ['new', 'New in these dates', masterOne?.newHcws],
                  ['existing', 'Existing before them', masterOne?.existingHcws],
                ]),
                ['verified', 'Verified', masterOne?.verifiedHcws],
              ].map(([key, label, row]) => ({
                key, label, detail: formatPct(row?.pct), size: row?.pct || 0, value: formatQty(row?.qty), href: row?.href,
              }))}
            />
            <p className="opx-note">
              {masterOne?.requiresDateRange
                ? 'Pick a From date to see new and existing workers.'
                : 'Verified is a share of every healthcare worker in the directory.'}
            </p>
          </Panel>
        ) : null}
      </div>
    </>
  );
}

export default function OpsOverviewBoard({
  data, loading, error, showValue, from, to, preset, presets, onFrom, onTo, onPreset, onRefresh,
}) {
  const [module, setModule] = useState('');
  const ready = Boolean(data?.modules);

  return (
    <div className="opx">
      <Toolbar
        {...{ from, to, preset, presets, onFrom, onTo, onPreset, module, loading, onRefresh }}
        onModule={setModule}
        generatedAt={data?.generatedAt}
      />

      {error ? <FeedbackBanner variant="error">{error}</FeedbackBanner> : null}

      {loading && !ready ? (
        <div className="opx-skeleton" aria-busy="true" aria-label="Loading the dashboard">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="ops-skel" />)}
        </div>
      ) : null}

      {!loading && !ready && !error ? (
        <EmptyState
          title="No figures yet"
          description="Refresh to load the figures for these dates."
          action={<button type="button" className="btn" onClick={onRefresh}>Refresh</button>}
        />
      ) : null}

      {ready ? (
        <div className={`opx-content${loading ? ' is-refreshing' : ''}`} aria-busy={loading}>
          <OverviewContent data={data} showValue={showValue} module={module} />
        </div>
      ) : null}
    </div>
  );
}
