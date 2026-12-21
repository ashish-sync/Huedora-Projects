import { useEffect, useState } from 'react';
import DataTable, { CellText } from '../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { api } from '../../shared/api.js';
import { formatDate } from '../../shared/dateFormat.js';
import { duration } from './duration.js';

const listDates = (dates) => (dates.length > 2 ? `${formatDate(dates[0])} and ${dates.length - 1} more` : dates.map((date) => formatDate(date)).join(', '));
const days = (dates) => <CellText sub={dates.length ? listDates(dates) : ''}>{String(dates.length)}</CellText>;

const COLUMNS = [
  { key: 'name', label: 'Employee', width: '17%', render: (row) => <CellText strong sub={row.pcName}>{row.name}</CellText> },
  { key: 'present', label: 'Present', width: '8%', render: (row) => <CellText>{String(row.present)}</CellText> },
  { key: 'absent', label: 'Absent', width: '13%', render: (row) => days(row.absent) },
  { key: 'leave', label: 'On leave', width: '13%', render: (row) => days(row.leave) },
  { key: 'holiday', label: 'Holiday', width: '13%', render: (row) => days(row.holiday) },
  { key: 'notMarked', label: 'Not marked', width: '13%', render: (row) => days(row.notMarked) },
  {
    key: 'used',
    label: 'Break time',
    width: '13%',
    render: (row) => <CellText sub={row.present ? `${duration(row.averageMs)} a day` : ''}>{duration(row.usedMs)}</CellText>,
  },
  {
    key: 'over',
    label: 'Over 1 hour',
    width: '10%',
    render: (row) => <CellText>{row.overDays ? `${row.overDays} day${row.overDays === 1 ? '' : 's'}` : 'Never'}</CellText>,
  },
];

/** Totals per person between two dates. */
export default function BreakSummary({ from, to }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const control = new AbortController();
    setData(null);
    setError('');
    api(`/breaks/summary?from=${from}&to=${to}`, { signal: control.signal }).then(
      (res) => { if (!control.signal.aborted) setData(res.data); },
      (err) => { if (!control.signal.aborted) setError(err.message); },
    );
    return () => control.abort();
  }, [from, to]);

  return (
    <>
      <FeedbackAlerts error={error} />
      {data?.holidays.length ? <p className="muted break-note">Office holidays: {data.holidays.map((date) => formatDate(date)).join(', ')}</p> : null}
      <DataTable
        label="Break totals"
        columns={COLUMNS}
        rows={data?.rows || []}
        rowKey={(row) => row.userId}
        rowName={(row) => row.name}
        loading={!data && !error}
        empty={{ title: 'Nothing recorded', description: 'No PCs were in use between these dates.' }}
      />
    </>
  );
}
