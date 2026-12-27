/** Every doctor who gave camp consent, with contact number, state and date. Admins only. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { NAV } from '../../shared/labels.js';
import { CAMP_PATH } from '../../shared/moduleRoutes.js';
import { useCampRecoveryActions } from './CampRecoveryActionsContext.jsx';
import { CampsFilters } from './components/CampsFilters.jsx';
import { campApi } from './campOpsApi.js';
import { DEFAULT_PAGE_SIZE, paginateClientRows } from './constants/pagination.js';
import { useCampOpsAuth } from './useCampOpsAuth.js';
import { campPager } from './utils/pager.js';
import { listChips, toggled } from './utils/listFilters.js';

const STATUS = {
  active: { tone: 'ok', label: 'Active' },
  expired: { tone: 'neutral', label: 'Expired' },
  stopped: { tone: 'warn', label: 'Stopped' },
  one_camp: { tone: 'info', label: 'One camp only' },
};
const later = (n) => (n ? `Used for ${n} later ${n === 1 ? 'camp' : 'camps'}` : '');

const COLUMNS = [
  { key: 'client', label: 'Client Name', width: '14%', render: (row) => <CellText strong>{row.clientName}</CellText> },
  { key: 'id', label: 'Camp ID', width: '9%', render: (row) => <CellText code>{row.campId}</CellText> },
  { key: 'division', label: 'Division / Therapy', width: '12%', render: (row) => <CellText>{row.division}</CellText> },
  { key: 'method', label: 'Method', width: '9%', render: (row) => <CellText>{row.method}</CellText> },
  { key: 'doctor', label: 'Doctor Name', width: '14%', render: (row) => <CellText sub={later(row.laterCamps)}>{row.doctorName}</CellText> },
  { key: 'mobile', label: 'Contact Number', width: '11%', render: (row) => <CellText>{row.mobile}</CellText> },
  { key: 'state', label: 'State', width: '10%', render: (row) => <CellText>{row.state}</CellText> },
  { key: 'date', label: 'Date of Consent', width: '11%', render: (row) => <CellText sub={row.how}>{row.consentDate}</CellText> },
  {
    key: 'status', label: 'Status', width: '10%',
    render: (row) => (
      <div className="cell-text doctor-consents-status">
        <CellStatus tone={STATUS[row.status]?.tone}>{STATUS[row.status]?.label || row.status}</CellStatus>
        {row.status === 'active' ? <span className="cell-text__sub">{`Till ${row.validTill}`}</span> : null}
      </div>
    ),
  },
];

/** Searched here in the browser, so names and numbers never go into a web address or a server log. */
function matches(row, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const digits = q.replace(/\D/g, '');
  return [row.doctorName, row.state, row.clientName, row.campId, row.division, row.method].some((text) => text.toLowerCase().includes(q))
    || (digits.length >= 4 && !/[a-z]/.test(q) && row.mobile.includes(digits.length > 10 ? digits.slice(-10) : digits));
}

const NO_FILTERS = { search: '', dateFrom: '', dateTo: '' };
const isoDay = (ddmmyyyy) => String(ddmmyyyy || '').split('-').reverse().join('-');
const inRange = (row, { dateFrom, dateTo }) => {
  const day = isoDay(row.consentDate);
  return (!dateFrom || day >= dateFrom) && (!dateTo || (day && day <= dateTo));
};

export default function DoctorConsentsPage() {
  const { canSeeDoctorConsents } = useCampOpsAuth();
  const { setRecoveryActions, clearRecoveryActions } = useCampRecoveryActions();
  const allowed = Boolean(canSeeDoctorConsents?.());
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
  const [selected, setSelected] = useState([]);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!allowed) return undefined;
    let active = true;
    campApi.doctorConsents()
      .then((res) => { if (active) setRows(res.data.data); })
      .catch((err) => { if (active) setError(err.message || 'Could not load doctor consents'); });
    return () => { active = false; };
  }, [allowed]);

  const found = useMemo(() => (rows || []).filter((row) => matches(row, filters.search) && inRange(row, filters)), [rows, filters]);
  const isFiltered = Boolean(filters.search || filters.dateFrom || filters.dateTo);

  const exportRows = useCallback(async () => {
    setExporting(true);
    setError('');
    try {
      const ids = selected.length ? selected : found.map((row) => row.id);
      await campApi.downloadDoctorConsents(selected.length || isFiltered ? ids : undefined);
    } catch (err) {
      setError(err.message || 'Could not download the list');
    } finally {
      setExporting(false);
    }
  }, [selected, found, isFiltered]);

  useEffect(() => {
    if (!allowed) return undefined;
    setRecoveryActions({ selectedCount: selected.length, exporting, onExport: found.length ? exportRows : null });
    return clearRecoveryActions;
  }, [allowed, selected, exporting, found, exportRows, setRecoveryActions, clearRecoveryActions]);

  const goTo = (nextPage, nextLimit = limit) => { setPage(nextPage); setLimit(nextLimit); setSelected([]); };
  const change = (next) => {
    if ('search' in next) setTyped(next.search);
    setFilters((prev) => ({ ...prev, ...next }));
    goTo(1);
  };

  if (!allowed) {
    return (
      <div className="card">
        <p className="muted">You do not have access to {NAV.CAMP_DOCTOR_CONSENTS}.</p>
        <Link to={CAMP_PATH.MANAGE} className="btn secondary">Back to {NAV.CAMP_MANAGE}</Link>
      </div>
    );
  }
  const { rows: shown, pagination } = paginateClientRows(found, page, limit);
  const shownIds = shown.map((row) => row.id);
  return (
    <>
      <FeedbackAlerts error={error} />
      <div className="card card--flush table-wrap camps-manage-card">
        <CampsFilters
          searchPlaceholder="Search client, division, doctor, number…"
          searchLabel="Search doctor consents"
          hideTomorrow
          showStatusFilter={false}
          search={typed}
          onSearchChange={setTyped}
          onSearchSubmit={() => change({ search: typed.trim() })}
          dateFrom={filters.dateFrom}
          dateTo={filters.dateTo}
          onDateFromChange={(dateFrom) => change({ dateFrom })}
          onDateToChange={(dateTo) => change({ dateTo })}
          onQuickSelect={change}
          onClearDates={() => change({ dateFrom: '', dateTo: '' })}
          activeChips={listChips(filters, change)}
          onClearAll={() => change(NO_FILTERS)}
        />
      </div>
      <DataTable
        label="Doctor consents"
        minWidth={1160}
        columns={COLUMNS}
        rows={shown}
        rowKey={(row) => row.id}
        rowName={(row) => [row.doctorName, row.campId].filter(Boolean).join(', ')}
        selection={{
          selected: new Set(selected),
          onToggle: (id) => setSelected((prev) => toggled(prev, id)),
          onToggleAll: () => setSelected(selected.length === shownIds.length ? [] : shownIds),
        }}
        loading={!rows && !error}
        empty={rows?.length
          ? { title: 'No one matches', description: 'Try a different search or other dates.' }
          : { title: 'No doctor consents yet', description: 'They appear here once doctors agree on camps with Digital Consent switched on.' }}
        pagination={campPager(pagination, limit, (next) => goTo(next), (next) => goTo(1, next))}
      />
    </>
  );
}
