import { Link } from 'react-router-dom';
import DataTable, { CellText } from '../../components/ui/DataTable.jsx';
import { formatDate, formatTime } from '../../shared/dateFormat.js';
import { campManageEditPath } from '../../shared/moduleRoutes.js';
import { campIssues, count } from './scoreDisplay.js';

/** How far a result is between the floor (0 points) and the target (100 points). */
function Measure({ kpi, result }) {
  const counted = result.points != null;
  return (
    <li className={`hcw-measure${counted ? '' : ' is-left-out'}`}>
      <div className="hcw-measure__name">
        <strong>{kpi.label}</strong>
        <span>{`Weight ${kpi.weight}`}</span>
      </div>
      <div
        className="hcw-measure__track"
        role="img"
        aria-label={`${result.percent == null ? 'No information' : `${result.percent}%`}. Floor ${kpi.floor}%, target ${kpi.target}%.`}
        style={{ '--value': `${result.percent ?? 0}%`, '--floor': `${kpi.floor}%`, '--target': `${kpi.target}%` }}
      >
        <span className="hcw-measure__fill" />
        <span className="hcw-measure__goal" />
      </div>
      <div className="hcw-measure__result">
        <strong>{result.percent == null ? 'No information' : `${result.percent}%`}</strong>
        <span>{counted ? `${result.points} of 100 points` : `Left out: known for ${result.measured} of ${count(result.camps, 'camp')}`}</span>
      </div>
    </li>
  );
}

const COLUMNS = [
  { key: 'camp', label: 'Camp ID', width: '16%', render: (c) => <Link className="hcw-camp-link" to={campManageEditPath(c.id)}>{c.campId}</Link> },
  { key: 'date', label: 'Date', width: '16%', render: (c) => <CellText sub={formatTime(c.startTime)}>{formatDate(c.date)}</CellText> },
  { key: 'client', label: 'Client', width: '22%', render: (c) => <CellText sub={c.city}>{c.clientName}</CellText> },
  {
    key: 'arrival',
    label: 'Arrived',
    width: '18%',
    render: (c) => (
      <CellText sub={c.timeMismatch ? 'In Time differs, please check' : { server: 'Selfie time', in_time: 'From In Time' }[c.arrivalSource]}>
        {c.arrival ? formatTime(c.arrival) : '-'}
      </CellText>
    ),
  },
  {
    key: 'issues',
    label: 'What cost points',
    width: '28%',
    render: (c) => {
      const issues = campIssues(c);
      return issues.length ? <ul className="hcw-issues">{issues.map((text) => <li key={text}>{text}</li>)}</ul> : <span className="muted">Nothing</span>;
    },
  },
];

/** The proof behind one worker's score: each measure, then every camp that counted. */
export default function HcwScoreDetail({ row, kpis }) {
  return (
    <div className="hcw-detail">
      <ul className="hcw-measures" aria-label={`Measures for ${row.name}`}>
        {kpis.map((kpi) => <Measure key={kpi.key} kpi={kpi} result={row.kpis.find((k) => k.key === kpi.key)} />)}
      </ul>
      <p className="hcw-basis">The two marks on each bar are the floor, where points start, and the target, which earns all 100.</p>
      {row.score != null && row.weight < 100 ? (
        <p className="hcw-basis">{`This score rests on ${row.weight}% of the scorecard. The rest is left out because too few camps have those details.`}</p>
      ) : null}
      <DataTable embedded label={`Camps counted for ${row.name}`} columns={COLUMNS} rows={row.camps} rowKey={(c) => c.id} />
    </div>
  );
}
