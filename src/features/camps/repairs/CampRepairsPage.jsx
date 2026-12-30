/** What the one-time repairs did: lost HCWs put back, overtime corrected, and camps left for staff. Admins only. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DataTable, { CellStatus, CellText } from '../../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../../components/ui/FeedbackBanner.jsx';
import { formatDate, formatDateTime } from '../../../shared/dateFormat.js';
import { NAV } from '../../../shared/labels.js';
import { CAMP_PATH, campManageEditPath } from '../../../shared/moduleRoutes.js';
import { csvEscape, downloadActivityLogCsv } from '../../audit/activityLogExport.js';
import { useCampRecoveryActions } from '../CampRecoveryActionsContext.jsx';
import { CampsFilters } from '../components/CampsFilters.jsx';
import { campApi } from '../campOpsApi.js';
import { DEFAULT_PAGE_SIZE, paginateClientRows } from '../constants/pagination.js';
import { useCampOpsAuth } from '../useCampOpsAuth.js';
import { listChips, toggled } from '../utils/listFilters.js';
import { campPager } from '../utils/pager.js';
import { VIEWS, describeRepair, matchesRepair, repairResult } from './repairText.js';

const COLUMNS = [
  { key: 'id', label: 'Camp ID', width: '11%', nowrap: true, render: (row) => <CellText code><Link to={campManageEditPath(row.id)}>{row.campId}</Link></CellText> },
  { key: 'client', label: 'Client', width: '18%', render: (row) => <CellText sub={row.division}>{row.clientName}</CellText> },
  { key: 'date', label: 'Camp Date', width: '11%', nowrap: true, render: (row) => <CellText>{formatDate(row.campDate)}</CellText> },
  { key: 'hcw', label: 'HCW now', width: '15%', render: (row) => <CellText>{row.hcwName || 'Not assigned'}</CellText> },
  { key: 'result', label: 'Result', width: '13%', render: (row) => { const { label, tone } = repairResult(row); return <CellStatus tone={tone}>{label}</CellStatus>; } },
  { key: 'detail', label: 'What happened', width: '32%', render: (row) => <CellText>{describeRepair(row)}</CellText> },
];
const NO_FILTERS = { search: '', dateFrom: '', dateTo: '' };
const EXPORT_HEADERS = ['Camp ID', 'Client', 'Division', 'Camp Date', 'HCW now', 'Result', 'What happened'];

/** Excel must not read a name that starts with = + - @ as a formula. */
const cell = (value) => csvEscape(/^[=+\-@]/.test(value) ? `'${value}` : value);

const toCsv = (rows) => `\uFEFF${[EXPORT_HEADERS, ...rows.map((row) => [
  row.campId, row.clientName, row.division, formatDate(row.campDate), row.hcwName || 'Not assigned', repairResult(row).label, describeRepair(row),
])].map((line) => line.map(cell).join(',')).join('\r\n')}`;

function JobLine({ label, job, rows }) {
  if (!job) return null;
  if (job.status !== 'completed') {
    return <p>{label}: {job.status === 'failed' ? 'stopped before it finished. It tries again when the system restarts.' : 'has not finished yet.'}</p>;
  }
  const left = rows.filter((row) => row.result === 'left').length;
  return <p>{label}: <strong>{rows.length - left}</strong> repaired, <strong>{left}</strong> left. Ran on {formatDateTime(job.at)}.</p>;
}

export default function CampRepairsPage() {
  const { canSeeCampRepairs } = useCampOpsAuth();
  const allowed = Boolean(canSeeCampRepairs?.());
  const { setRecoveryActions, clearRecoveryActions } = useCampRecoveryActions();
  const [typed, setTyped] = useState('');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [view, setView] = useState('');
  const [selected, setSelected] = useState([]);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);

  useEffect(() => {
    if (!allowed) return undefined;
    let active = true;
    campApi.repairs()
      .then((res) => { if (active) setData(res.data.data); })
      .catch((err) => { if (active) setError(err.message || 'Could not load the repairs'); });
    return () => { active = false; };
  }, [allowed]);

  const shown = useMemo(() => (data?.rows || []).filter((row) => matchesRepair(row, { ...filters, view })), [data, filters, view]);
  const exportRows = useCallback(() => {
    const rows = selected.length ? shown.filter((row) => selected.includes(row.key)) : shown;
    downloadActivityLogCsv(toCsv(rows), 'camp-repairs.csv');
  }, [shown, selected]);
  useEffect(() => {
    if (!allowed) return undefined;
    setRecoveryActions({ selectedCount: selected.length, onExport: shown.length ? exportRows : null });
    return clearRecoveryActions;
  }, [allowed, selected, shown, exportRows, setRecoveryActions, clearRecoveryActions]);

  const goTo = (nextPage, nextLimit = limit) => { setPage(nextPage); setLimit(nextLimit); setSelected([]); };
  const change = (next) => {
    if ('search' in next) setTyped(next.search);
    setFilters((prev) => ({ ...prev, ...next }));
    goTo(1);
  };
  const changeView = (next) => { setView(next); goTo(1); };

  if (!allowed) {
    return (
      <div className="card">
        <p className="muted">You do not have access to {NAV.CAMP_REPAIRS}.</p>
        <Link to={CAMP_PATH.MANAGE} className="btn secondary">Back to {NAV.CAMP_MANAGE}</Link>
      </div>
    );
  }
  const { rows, pagination } = paginateClientRows(shown, page, limit);
  const keys = rows.map((row) => row.key);
  const isFiltered = Boolean(view) || Object.values(filters).some(Boolean);
  const viewLabel = VIEWS.find(({ value }) => value === view).label;
  return (
    <>
      <FeedbackAlerts error={error} />
      <div className="card card--flush table-wrap camps-manage-card">
        <CampsFilters
          searchPlaceholder="Search camp ID, client, division, HCW…"
          searchLabel="Search camp repairs"
          choice={{ label: 'Result', value: view, options: VIEWS, onChange: changeView }}
          showStatusFilter={false}
          search={typed}
          onSearchChange={setTyped}
          onSearchSubmit={() => change({ search: typed.trim() })}
          dateFrom={filters.dateFrom}
          dateTo={filters.dateTo}
          onDateFromChange={(value) => change({ dateFrom: value })}
          onDateToChange={(value) => change({ dateTo: value })}
          onQuickSelect={change}
          onClearDates={() => change({ dateFrom: '', dateTo: '' })}
          activeChips={[...listChips(filters, change), ...(view ? [{ key: 'view', label: viewLabel, onRemove: () => changeView('') }] : [])]}
          onClearAll={() => { change(NO_FILTERS); changeView(''); }}
        />
        {data ? (
          <div className="camp-repairs__summary">
            <JobLine label="Lost HCWs" job={data.jobs.hcw} rows={data.rows.filter((row) => row.repair === 'hcw')} />
            <JobLine label="Overtime rounding" job={data.jobs.overtime} rows={data.rows.filter((row) => row.repair === 'overtime')} />
            <JobLine label="Overtime after a time change" job={data.jobs.times} rows={data.rows.filter((row) => row.repair === 'times')} />
          </div>
        ) : null}
      </div>
      <DataTable
        label={NAV.CAMP_REPAIRS}
        minWidth={1000}
        columns={COLUMNS}
        rows={rows}
        rowKey={(row) => row.key}
        rowName={(row) => row.campId}
        selection={{
          selected: new Set(selected),
          onToggle: (key) => setSelected((prev) => toggled(prev, key)),
          onToggleAll: () => setSelected(selected.length === keys.length ? [] : keys),
        }}
        loading={!data && !error}
        empty={isFiltered
          ? { title: 'No camps match', description: 'Try another search, result or other dates.' }
          : { title: 'No camps needed repair', description: 'Camps the system corrects or leaves for staff appear here.' }}
        pagination={campPager(pagination, limit, (next) => goTo(next), (next) => goTo(1, next))}
      />
    </>
  );
}
