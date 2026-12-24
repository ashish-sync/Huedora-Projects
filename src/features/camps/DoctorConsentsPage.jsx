/** Every doctor who gave camp consent, with contact number, state and date. Admins only. */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { NAV } from '../../shared/labels.js';
import { CAMP_PATH } from '../../shared/moduleRoutes.js';
import { campApi } from './campOpsApi.js';
import { useCampOpsAuth } from './useCampOpsAuth.js';

const STATUS = {
  active: { tone: 'ok', label: 'Active' },
  expired: { tone: 'neutral', label: 'Expired' },
  stopped: { tone: 'warn', label: 'Stopped' },
  one_camp: { tone: 'info', label: 'One camp only' },
};
const later = (n) => (n ? `Used for ${n} later ${n === 1 ? 'camp' : 'camps'}` : '');

const COLUMNS = [
  { key: 'doctor', label: 'Doctor Name', width: '16%', render: (row) => <CellText strong sub={later(row.laterCamps)}>{row.doctorName}</CellText> },
  { key: 'mobile', label: 'Contact Number', width: '12%', render: (row) => <CellText>{row.mobile}</CellText> },
  { key: 'state', label: 'State', width: '11%', render: (row) => <CellText>{row.state}</CellText> },
  { key: 'date', label: 'Date of Consent', width: '12%', render: (row) => <CellText sub={row.how}>{row.consentDate}</CellText> },
  { key: 'client', label: 'Client', width: '14%', render: (row) => <CellText sub={row.campId}>{row.clientName}</CellText> },
  { key: 'division', label: 'Division', width: '12%', render: (row) => <CellText>{row.division}</CellText> },
  { key: 'method', label: 'Method', width: '11%', render: (row) => <CellText>{row.method}</CellText> },
  {
    key: 'status', label: 'Status', width: '12%',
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
  return [row.doctorName, row.state, row.clientName, row.division, row.method].some((text) => text.toLowerCase().includes(q))
    || (digits.length >= 4 && !/[a-z]/.test(q) && row.mobile.includes(digits.length > 10 ? digits.slice(-10) : digits));
}

export default function DoctorConsentsPage() {
  const { canSeeDoctorConsents } = useCampOpsAuth();
  const allowed = Boolean(canSeeDoctorConsents?.());
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!allowed) return undefined;
    let active = true;
    campApi.doctorConsents()
      .then((res) => { if (active) setRows(res.data.data); })
      .catch((err) => { if (active) setError(err.message || 'Could not load doctor consents'); });
    return () => { active = false; };
  }, [allowed]);

  const found = useMemo(() => (rows || []).filter((row) => matches(row, query)), [rows, query]);

  async function download() {
    setDownloading(true);
    setError('');
    try {
      await campApi.downloadDoctorConsents();
    } catch (err) {
      setError(err.message || 'Could not download the list');
    } finally {
      setDownloading(false);
    }
  }

  if (!allowed) {
    return (
      <div className="card">
        <p className="muted">You do not have access to {NAV.CAMP_DOCTOR_CONSENTS}.</p>
        <Link to={CAMP_PATH.MANAGE} className="btn secondary">Back to {NAV.CAMP_MANAGE}</Link>
      </div>
    );
  }
  return (
    <>
      <div className="toolbar toolbar--page doctor-consents-bar">
        <input
          type="search"
          aria-label="Search doctor consents"
          placeholder="Search doctor, number, state, client, division or method"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPage(1); }}
        />
        <Button variant="secondary" size="compact" disabled={!rows?.length || downloading} onClick={download}>
          {downloading ? 'Downloading…' : 'Download all (Excel)'}
        </Button>
      </div>
      <FeedbackAlerts error={error} />
      <DataTable
        label="Doctor consents"
        minWidth={1040}
        columns={COLUMNS}
        rows={found.slice((page - 1) * limit, page * limit)}
        rowKey={(row) => row.id}
        loading={!rows && !error}
        empty={rows?.length
          ? { title: 'No one matches', description: 'Try a different search.' }
          : { title: 'No doctor consents yet', description: 'They appear here once doctors agree on camps with Digital Consent switched on.' }}
        pagination={{ page, limit, total: found.length, pages: Math.ceil(found.length / limit), onPageChange: setPage, onLimitChange: (next) => { setLimit(next); setPage(1); } }}
      />
    </>
  );
}
