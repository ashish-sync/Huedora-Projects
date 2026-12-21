import { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, CalendarOff, UserX, Volume2, VolumeX } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import DateRangeFilter from '../../components/ui/DateRangeFilter.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { api, downloadExcel } from '../../shared/api.js';
import { formatTime } from '../../shared/dateFormat.js';
import { istTodayIso } from '../../shared/istTime.js';
import BreakSummary from './BreakSummary.jsx';
import MarkDialog from './MarkDialog.jsx';
import { isSoundOn, playAlarm, turnSoundOff, turnSoundOn } from './alertSound.js';
import { duration } from './duration.js';

const REFRESH_MS = 5000;
const ALARM_GAP_MS = 15_000;

const STATUS = {
  on_break: ['On break', 'info'],
  not_registered: ['Locked, not registered', 'danger'],
  working: ['Working', 'ok'],
  not_started: ['Shift not started', 'warn'],
  no_contact: ['PC out of contact', 'warn'],
  signed_off: ['Signed off', 'neutral'],
  shift_over: ['Shift over', 'neutral'],
  away: ['Not in yet', 'neutral'],
  absent: ['Absent', 'danger'],
  leave: ['On leave', 'info'],
  holiday: ['Holiday', 'neutral'],
};

/** On any other day only attendance matters, not what the PC is doing. */
const ATTENDANCE = {
  ...STATUS,
  present: ['Present', 'ok'],
  not_marked: ['Not marked', 'warn'],
  day_off: ['Sunday', 'neutral'],
  waiting: ['Upcoming', 'neutral'],
};

const clock = (ms) => formatTime(new Date(ms).toISOString());

function TimeUsed({ row, limitMs }) {
  const tone = row.over ? 'is-over' : undefined;
  return (
    <div className="break-used">
      <span className={tone}>{duration(row.usedMs)}</span>
      <progress className={tone} max={limitMs} value={Math.min(row.usedMs, limitMs)} aria-label={`Break time used by ${row.name}`} />
    </div>
  );
}

function columnsFor(isToday, limitMs) {
  return [
    { key: 'name', label: 'Employee', width: '24%', render: (row) => <CellText strong sub={row.pcName}>{row.name}</CellText> },
    {
      key: 'status',
      label: 'Status',
      width: '24%',
      render: (row) => {
        const [label, tone] = isToday ? STATUS[row.status] : ATTENDANCE[row.attendance];
        return (
          <div className="cell-text">
            <span><CellStatus tone={tone}>{label}</CellStatus></span>
            {isToday && row.since ? <span className="muted">since {clock(row.since)}</span> : null}
          </div>
        );
      },
    },
    { key: 'used', label: 'Break time used', width: '20%', render: (row) => <TimeUsed row={row} limitMs={limitMs} /> },
    {
      key: 'breaks',
      label: 'Breaks',
      width: '12%',
      render: (row) => <CellText sub={row.missedSlots ? `${row.missedSlots} no slot` : ''}>{String(row.breakCount)}</CellText>,
    },
    { key: 'shift', label: 'Shift', width: '20%', render: (row) => <CellText sub={row.startedAt ? `Started ${clock(row.startedAt)}` : row.shift ? '' : 'Set it in Access Control'}>{row.shift || 'Not set'}</CellText> },
  ];
}

function Alerts({ items, onAcknowledge }) {
  return (
    <section className="break-alerts" role="alert">
      {items.map(({ row, alert }) => (
        <div key={`${row.userId}${alert}`}>
          <BellRing size={20} aria-hidden="true" />
          <p>
            <strong>{row.name}</strong>{' '}
            {alert === 'over_limit' ? `is over the daily limit: ${duration(row.usedMs)} of break today` : `is locked without a break slot since ${clock(row.since)}`}
          </p>
          <Button size="compact" variant="secondary" onClick={() => onAcknowledge(row, alert)} aria-label={`Acknowledge alert for ${row.name}`}>Acknowledge</Button>
        </div>
      ))}
    </section>
  );
}

function Slots({ used, total }) {
  return (
    <p className="break-slots">
      {Array.from({ length: total }, (_, i) => <span key={i} className={i < used ? 'is-used' : undefined} aria-hidden="true" />)}
      <strong>{used} of {total}</strong> on break
    </p>
  );
}

/** One day. `date` is empty for today, which stays live. */
function DayBoard({ date }) {
  const today = istTodayIso();
  const [board, setBoard] = useState(null);
  const [error, setError] = useState('');
  const [sound, setSound] = useState(isSoundOn);
  const [marking, setMarking] = useState(null);
  const [message, setMessage] = useState('');
  const lastAlarm = useRef(0);

  const load = useCallback(async (signal) => {
    try {
      const { data } = await api(`/breaks/board${date ? `?date=${date}` : ''}`, { signal });
      if (signal.aborted) return;
      setBoard(data);
      setError('');
      const ringing = data.isToday && data.rows.some((row) => row.alerts.length);
      if (!ringing) lastAlarm.current = 0;
      else if (Date.now() - lastAlarm.current >= ALARM_GAP_MS) {
        lastAlarm.current = Date.now();
        playAlarm();
      }
    } catch (err) {
      if (signal.aborted) return;
      setError(err.message);
    }
    // The browser can stop the sound by itself, for example after the PC sleeps.
    setSound(isSoundOn());
  }, [date]);

  // Today refreshes every 5 seconds, one request at a time. A past day loads once.
  const reload = useRef(() => {});
  useEffect(() => {
    const control = new AbortController();
    let timer;
    const tick = async () => {
      window.clearTimeout(timer);
      await load(control.signal);
      window.clearTimeout(timer);
      if (!control.signal.aborted && !date) timer = window.setTimeout(tick, REFRESH_MS);
    };
    reload.current = tick;
    tick();
    return () => {
      control.abort();
      window.clearTimeout(timer);
    };
  }, [load, date]);

  useEffect(() => {
    turnSoundOn().then(setSound);
    return turnSoundOff;
  }, []);

  async function enableSound() {
    const on = await turnSoundOn();
    setSound(on);
    if (on) playAlarm();
  }

  async function acknowledge(row, alert) {
    try {
      await api('/breaks/acknowledge', { method: 'POST', body: { userId: row.userId, alert } });
      await reload.current();
    } catch (err) {
      setError(err.message);
    }
  }

  const isToday = !date;
  const rows = board?.rows || [];
  const alerts = !isToday ? [] : rows.flatMap((row) => row.alerts.map((alert) => ({ row, alert })));

  return (
    <>
      <FeedbackAlerts error={error} success={message} />
      {alerts.length ? <Alerts items={alerts} onAcknowledge={acknowledge} /> : null}
      <div className="break-bar">
        {isToday ? <Slots used={board?.onBreak ?? 0} total={board?.maxOnBreak ?? 3} /> : null}
        {board?.isHoliday ? <CellStatus tone="info">Office holiday</CellStatus> : null}
        {isToday && sound ? <span className="break-sound muted"><Volume2 size={16} aria-hidden="true" /> Sound is on</span> : null}
        {isToday && !sound ? <Button variant="danger" icon={<VolumeX size={16} />} onClick={enableSound}>Sound is off. Turn on</Button> : null}
        <Button variant="secondary" icon={<CalendarOff size={16} />} onClick={() => setMarking({})}>Office holiday</Button>
      </div>
      <DataTable
        label="Breaks"
        columns={columnsFor(isToday, board?.limitMs || 3_600_000)}
        rows={rows}
        rowKey={(row) => row.userId}
        rowTone={(row) => (isToday && row.alerts.length ? 'danger' : undefined)}
        rowName={(row) => row.name}
        actions={(row) => [
          !row.startedAt && { key: 'mark', label: 'Mark attendance', icon: UserX, onClick: () => setMarking({ person: row, current: row.mark }) },
        ]}
        loading={!board && !error}
        empty={isToday
          ? { title: 'No PCs added yet', description: 'Open Manage PCs to add the first one.' }
          : { title: 'Nothing recorded', description: 'No PCs were in use on this day.' }}
      />
      {marking ? (
        <MarkDialog
          person={marking.person}
          current={marking.current}
          date={date || today}
          onClose={() => setMarking(null)}
          onSaved={(text) => {
            setMarking(null);
            setMessage(text);
            reload.current();
          }}
        />
      ) : null}
    </>
  );
}

/** Break Monitoring for a day or a range of days, with an Excel file of either. */
export default function BreakBoard() {
  const today = istTodayIso();
  const [draft, setDraft] = useState({ from: today, to: today });
  // Empty means today, so a page left open overnight moves on to the new day.
  const [shown, setShown] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const complete = () => {
    if (draft.from && draft.to) return true;
    setError('Choose a From and To date');
    return false;
  };

  function submit() {
    if (!complete()) return;
    setError('');
    setShown(draft.from === today && draft.to === today ? null : draft);
  }

  function clear() {
    setError('');
    setDraft({ from: today, to: today });
    setShown(null);
  }

  async function exportExcel() {
    if (!complete()) return;
    setExporting(true);
    setError('');
    try {
      await downloadExcel(`/breaks/export?from=${draft.from}&to=${draft.to}`, `Break_Monitoring_${draft.from}_to_${draft.to}.xlsx`);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <DateRangeFilter
        className="break-range"
        from={draft.from}
        to={draft.to}
        onFromChange={(from) => setDraft((d) => ({ ...d, from }))}
        onToChange={(to) => setDraft((d) => ({ ...d, to }))}
        onSubmit={submit}
        onClear={clear}
        onExport={exportExcel}
        exporting={exporting}
        clearLabel="Today"
      />
      <FeedbackAlerts error={error} />
      {shown && shown.from !== shown.to
        ? <BreakSummary from={shown.from} to={shown.to} />
        : <DayBoard key={shown?.from || 'today'} date={shown && shown.from !== today ? shown.from : ''} />}
    </>
  );
}
