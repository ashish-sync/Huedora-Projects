import { useEffect, useMemo, useState } from 'react';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import PageShell from '../../components/ui/PageShell.jsx';
import { MODULE } from '../../shared/labels.js';
import { api } from '../../shared/api.js';
import { todayIso } from '../../shared/dateFormat.js';
import HcwScoreDetail from './HcwScoreDetail.jsx';
import { BANDS, biggestGap, count, monthName, whyNoScore } from './scoreDisplay.js';
import './performance.css';

function columns(kpis, rules) {
  return [
    { key: 'name', label: 'Healthcare worker', width: '28%', render: (row) => <CellText strong sub={row.category}>{row.name}</CellText> },
    { key: 'camps', label: 'Camps', width: '10%', render: (row) => <CellText>{String(row.camps.length)}</CellText> },
    {
      key: 'score',
      label: 'Score',
      width: '24%',
      render: (row) => (row.score == null ? (
        <CellText sub={whyNoScore(row, rules)}>{BANDS.none.label}</CellText>
      ) : (
        <span className="hcw-score">
          <strong>{row.score}</strong>
          <CellStatus tone={BANDS[row.band].tone}>{BANDS[row.band].label}</CellStatus>
        </span>
      )),
    },
    {
      key: 'trend',
      label: 'Last 3 months',
      width: '18%',
      render: (row) => (
        <ol className="hcw-trend">
          {row.trend.map((t) => <li key={t.month}><strong>{t.score ?? '-'}</strong><span>{monthName(t.month)}</span></li>)}
        </ol>
      ),
    },
    {
      key: 'focus',
      label: 'Biggest gap',
      width: '20%',
      render: (row) => {
        const gap = row.score == null ? null : biggestGap(row, kpis);
        return <CellText>{gap ? gap.label : row.score == null ? '-' : 'None'}</CellText>;
      },
    },
  ];
}

function HowItWorks({ kpis, rules }) {
  return (
    <details className="hcw-how card">
      <summary>How scores work</summary>
      <p>
        Reaching the target earns full points and the floor earns none. {rules.strong} and above is Strong, {rules.onTrack} to {rules.strong - 1} is
        On track, and below {rules.onTrack} is Needs support.
      </p>
      <dl>
        {kpis.map((kpi) => (
          <div key={kpi.key}>
            <dt>{kpi.label}</dt>
            <dd>{kpi.help}</dd>
            <dd className="hcw-how__numbers">{`Weight ${kpi.weight}, floor ${kpi.floor}%, target ${kpi.target}%`}</dd>
          </div>
        ))}
      </dl>
      <p>
        Missing details are never counted as a fault. A worker needs {rules.minCamps} camps in the month for a score. Weather, client cancellations and device
        failures don&apos;t count, and neither do patient or prescription numbers.
      </p>
    </details>
  );
}

/** Healthcare worker scores for one month, with the camps behind each one. Admins only. */
export default function PerformancePage() {
  const thisMonth = todayIso().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [band, setBand] = useState('');
  const [open, setOpen] = useState(() => new Set());
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  useEffect(() => {
    const control = new AbortController();
    setData(null);
    setError('');
    setOpen(new Set());
    api(`/performance/hcw?month=${month}`, { signal: control.signal }).then(
      (res) => { if (!control.signal.aborted) setData(res.data); },
      (err) => { if (!control.signal.aborted) setError(err.message); },
    );
    return () => control.abort();
  }, [month]);

  useEffect(() => setPage(1), [month, query, band, limit]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.rows || []).filter((row) => (!band || row.band === band) && (!q || row.name.toLowerCase().includes(q)));
  }, [data, query, band]);

  const toggle = (key) => setOpen((prev) => {
    const next = new Set(prev);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  const bandCounts = Object.entries(BANDS).map(([key, { label }]) => ({
    key,
    label,
    value: data ? data.rows.filter((row) => row.band === key).length : '-',
    active: band === key,
    onClick: () => setBand((prev) => (prev === key ? '' : key)),
  }));
  const { open: notClosed = 0, unnamed = 0 } = data?.skipped || {};

  return (
    <PageShell
      breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: 'Performance' }]}
      title="Performance"
      description="Healthcare worker scores from their camps. On trial: use them for coaching, not for pay."
      stackMetrics
      kpis={bandCounts}
      toolbar={(
        <>
          <input type="search" className="hcw-filter" aria-label="Search by name" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} />
          <input type="month" className="hcw-filter" aria-label="Month" max={thisMonth} value={month} onChange={(e) => { if (e.target.value && e.target.value <= thisMonth) setMonth(e.target.value); }} />
        </>
      )}
    >
      <FeedbackAlerts error={error} />
      {notClosed || unnamed ? (
        <ul className="hcw-notes muted">
          {notClosed ? <li>{count(notClosed, 'camp')} not counted yet: not marked executed.</li> : null}
          {unnamed ? <li>{count(unnamed, 'cancelled camp')} not counted: the worker&apos;s name was not kept.</li> : null}
        </ul>
      ) : null}
      <DataTable
        label="Healthcare worker scores"
        columns={columns(data?.kpis || [], data?.rules || {})}
        rows={rows.slice((page - 1) * limit, page * limit)}
        rowKey={(row) => row.key}
        rowName={(row) => row.name}
        loading={!data && !error}
        expand={{
          open,
          onToggle: toggle,
          label: (row, isOpen) => `${isOpen ? 'Hide' : 'Show'} the camps behind ${row.name}'s score`,
          render: (row) => <HcwScoreDetail row={row} kpis={data.kpis} />,
        }}
        empty={data?.rows.length
          ? { title: 'No one matches', description: 'Clear the search or choose another group.' }
          : { title: 'No scores for this month', description: 'Scores appear once camps are marked executed.' }}
        pagination={{ page, limit, total: rows.length, pages: Math.ceil(rows.length / limit), onPageChange: setPage, onLimitChange: setLimit }}
      />
      {data ? <HowItWorks kpis={data.kpis} rules={data.rules} /> : null}
    </PageShell>
  );
}
