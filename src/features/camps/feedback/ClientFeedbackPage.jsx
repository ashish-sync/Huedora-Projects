/** What clients said about completed camps: averages by HCW, client and programme, and every answer. */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DataTable, { CellText } from '../../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../../components/ui/FeedbackBanner.jsx';
import { formatDate } from '../../../shared/dateFormat.js';
import { DateInput } from '../components/DateInput';
import { campApi } from '../campOpsApi.js';
import { RATINGS, isLow } from './feedbackRatings.js';

const VIEWS = [
  { key: 'byHcw', label: 'By HCW', name: 'HCW Name' },
  { key: 'byClient', label: 'By client', name: 'Client' },
  { key: 'byProgramme', label: 'By programme', name: 'Programme' },
  { key: 'responses', label: 'All feedback' },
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
  const [range, setRange] = useState({ dateFrom: '', dateTo: '' });
  const [view, setView] = useState('byHcw');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);

  const { dateFrom, dateTo } = range;
  const badRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  useEffect(() => {
    if (badRange) return undefined;
    let active = true;
    setData(null);
    setError('');
    campApi.feedbackResults({ ...(dateFrom ? { dateFrom } : {}), ...(dateTo ? { dateTo } : {}) })
      .then((res) => { if (active) setData(res.data.data); })
      .catch((err) => { if (active) setError(err.message || 'Could not load client feedback'); });
    return () => { active = false; };
  }, [dateFrom, dateTo, badRange]);

  const change = (key) => (value) => { setRange((prev) => ({ ...prev, [key]: value?.target ? value.target.value : value })); setPage(1); };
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
        empty={{ title: 'No client feedback yet', description: dateFrom || dateTo ? 'Try other dates.' : 'Answers appear here after clients fill in the form sent when a camp is marked complete.' }}
        pagination={{ page, limit, total: rows.length, pages: Math.ceil(rows.length / limit), onPageChange: setPage, onLimitChange: (next) => { setLimit(next); setPage(1); } }}
      />
    </>
  );
}
