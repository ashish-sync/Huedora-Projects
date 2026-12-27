/** What clients said about completed camps: every answer, and averages by HCW, client and programme. Admins only. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../../components/ui/Button.jsx';
import DataTable, { CellText } from '../../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../../components/ui/FeedbackBanner.jsx';
import { formatDate } from '../../../shared/dateFormat.js';
import { NAV } from '../../../shared/labels.js';
import { CAMP_PATH } from '../../../shared/moduleRoutes.js';
import { DateInput } from '../components/DateInput';
import { campApi } from '../campOpsApi.js';
import { useCampOpsAuth } from '../useCampOpsAuth.js';
import { RATINGS, isLow } from './feedbackRatings.js';

const VIEWS = [
  { key: 'responses', label: 'All answers' },
  { key: 'byHcw', label: 'HCW-wise', name: 'HCW Name' },
  { key: 'byClient', label: 'Client-wise', name: 'Client' },
  { key: 'byProgramme', label: 'Programme-wise', name: 'Programme' },
];
const score = (n, digits) => (n == null ? '-' : <span className={isLow(n) ? 'client-feedback__low' : ''}>{digits ? n.toFixed(digits) : n}</span>);
const ratingColumns = (read, digits) => RATINGS.map(({ key, label }) => ({ key, label, width: '12%', render: (row) => score(read(row)?.[key], digits) }));

const averageColumns = (name) => [
  { key: 'name', label: name, width: '28%', render: (row) => <CellText strong>{row.name}</CellText> },
  { key: 'responses', label: 'Answers', width: '10%', render: (row) => row.responses },
  ...ratingColumns((row) => row.averages, 1),
];
const ANSWER_COLUMNS = [
  {
    key: 'camp', label: 'Camp', width: '15%',
    render: (row) => <CellText sub={formatDate(row.campDate)}><Link to={`/camp-one/manage/${row.id}/edit`}>{row.campId || 'Open camp'}</Link></CellText>,
  },
  { key: 'client', label: 'Client', width: '15%', render: (row) => <CellText sub={row.hcwName}>{row.clientName}</CellText> },
  ...ratingColumns((row) => row.ratings, 0).map((column) => ({ ...column, width: '9%' })),
  { key: 'comment', label: 'Comment', width: '25%', render: (row) => <CellText sub={row.responderName || row.contactName}>{row.comment}</CellText> },
];

export default function ClientFeedbackPage() {
  const { canSeeClientFeedback } = useCampOpsAuth();
  const allowed = Boolean(canSeeClientFeedback?.());
  const [filters, setFilters] = useState({ dateFrom: '', dateTo: '', client: '' });
  const [clients, setClients] = useState([]);
  const [downloading, setDownloading] = useState(false);
  const [view, setView] = useState('responses');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  const { dateFrom, dateTo, client } = filters;
  const badRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  useEffect(() => {
    if (!allowed || badRange) return undefined;
    let active = true;
    setData(null);
    setError('');
    campApi.feedbackResults({ dateFrom, dateTo, client })
      .then((res) => { if (active) { setData(res.data.data); setClients(res.data.data.clients || []); } })
      .catch((err) => { if (active) setError(err.message || 'Could not load client feedback'); });
    return () => { active = false; };
  }, [allowed, dateFrom, dateTo, client, badRange]);

  const change = (key) => (value) => { setFilters((prev) => ({ ...prev, [key]: value?.target ? value.target.value : value })); setPage(1); };
  async function download() {
    setDownloading(true);
    setError('');
    try {
      await campApi.downloadFeedback({ dateFrom, dateTo, client });
    } catch (err) {
      setError(err.message || 'Could not download the feedback');
    } finally {
      setDownloading(false);
    }
  }

  if (!allowed) {
    return (
      <div className="card">
        <p className="muted">You do not have access to {NAV.CAMP_FEEDBACK}.</p>
        <Link to={CAMP_PATH.MANAGE} className="btn secondary">Back to {NAV.CAMP_MANAGE}</Link>
      </div>
    );
  }
  const current = VIEWS.find((v) => v.key === view);
  const rows = data?.[view] || [];
  return (
    <>
      <div className="toolbar toolbar--page client-feedback__bar">
        <div className="client-feedback__views" role="group" aria-label="Show feedback">
          {VIEWS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={`btn secondary btn-compact date-quick-btn${view === key ? ' is-active' : ''}`}
              aria-pressed={view === key}
              onClick={() => { setView(key); setPage(1); }}
            >
              {label}
            </button>
          ))}
        </div>
        <DateInput id="feedback-from" label="Camps from" value={dateFrom} onChange={change('dateFrom')} />
        <DateInput id="feedback-to" label="Camps to" value={dateTo} onChange={change('dateTo')} />
        <label className="client-feedback__client">
          <span>Client</span>
          <select value={client} onChange={change('client')}>
            <option value="">All clients</option>
            {[...new Set([...clients, client])].filter(Boolean).map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <Button variant="secondary" size="compact" disabled={!data?.asked || badRange || downloading} onClick={download}>
          {downloading ? 'Downloading…' : 'Download Excel'}
        </Button>
      </div>
      <FeedbackAlerts error={badRange ? 'The first date must be before the second.' : error} />
      {data ? (
        <p className="client-feedback__summary">
          <strong>{data.answered}</strong> of {data.asked} feedback requests answered.
          {data.answered ? <> Average overall experience: <strong>{data.averages.overall.toFixed(1)}</strong> out of 5.</> : null}
        </p>
      ) : null}
      <DataTable
        label={current.label}
        minWidth={1040}
        columns={current.name ? averageColumns(current.name) : ANSWER_COLUMNS}
        rows={rows.slice((page - 1) * limit, page * limit)}
        rowKey={(row) => row.key || row.id}
        loading={!data && !error && !badRange}
        empty={{ title: 'No client feedback yet', description: dateFrom || dateTo || client ? 'Try other dates or another client.' : 'Answers appear here after clients fill in the form sent when a camp is marked complete.' }}
        pagination={{ page, limit, total: rows.length, pages: Math.ceil(rows.length / limit), onPageChange: setPage, onLimitChange: (next) => { setLimit(next); setPage(1); } }}
      />
    </>
  );
}
