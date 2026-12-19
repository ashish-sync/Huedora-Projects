import { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, CalendarClock, Volume2, VolumeX } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { DateInput } from '../../components/ui/DateInput.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { api } from '../../shared/api.js';
import { formatTime } from '../../shared/dateFormat.js';
import { istTodayIso } from '../../shared/istTime.js';
import ChangeShift from './ChangeShift.jsx';
import { isSoundOn, playAlarm, turnSoundOff, turnSoundOn } from './alertSound.js';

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
  away: ['Not in', 'neutral'],
};

const minutes = (ms) => `${Math.floor(ms / 60_000)} min`;
const clock = (ms) => formatTime(new Date(ms).toISOString());

function TimeUsed({ row, limitMs }) {
  const tone = row.over ? 'is-over' : undefined;
  return (
    <div className="break-used">
      <span className={tone}>{minutes(row.usedMs)}</span>
      <progress className={tone} max={limitMs} value={Math.min(row.usedMs, limitMs)} aria-label={`Break time used by ${row.name}`} />
    </div>
  );
}

function columnsFor(isPast, limitMs) {
  return [
    { key: 'name', label: 'Employee', width: '24%', render: (row) => <CellText strong sub={row.pcName}>{row.name}</CellText> },
    isPast ? null : {
      key: 'status',
      label: 'Status',
      width: '24%',
      render: (row) => {
        const [label, tone] = STATUS[row.status];
        return (
          <div className="cell-text">
            <span><CellStatus tone={tone}>{label}</CellStatus></span>
            {row.since ? <span className="muted">since {clock(row.since)}</span> : null}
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
    { key: 'shift', label: 'Shift', width: '20%', render: (row) => <CellText sub={row.startedAt ? `Started ${clock(row.startedAt)}` : ''}>{row.shift || 'Not started'}</CellText> },
  ].filter(Boolean);
}

function Alerts({ items, onAcknowledge }) {
  return (
    <section className="break-alerts" role="alert">
      {items.map(({ row, alert }) => (
        <div key={`${row.userId}${alert}`}>
          <BellRing size={20} aria-hidden="true" />
          <p>
            <strong>{row.name}</strong>{' '}
            {alert === 'over_limit' ? `is over the daily limit: ${minutes(row.usedMs)} of break today` : `is locked without a break slot since ${clock(row.since)}`}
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

/** The live board. `date` is empty for today. */
export default function BreakBoard() {
  const today = istTodayIso();
  const [date, setDate] = useState('');
  const [board, setBoard] = useState(null);
  const [error, setError] = useState('');
  const [sound, setSound] = useState(isSoundOn);
  const [changing, setChanging] = useState(null);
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

  function pickDate(next) {
    setBoard(null);
    setDate(next && next !== today ? next : '');
  }

  const isPast = Boolean(date);
  const rows = board?.rows || [];
  const alerts = isPast ? [] : rows.flatMap((row) => row.alerts.map((alert) => ({ row, alert })));

  return (
    <>
      <FeedbackAlerts error={error} />
      {alerts.length ? <Alerts items={alerts} onAcknowledge={acknowledge} /> : null}
      <div className="break-bar">
        {isPast ? null : <Slots used={board?.onBreak ?? 0} total={board?.maxOnBreak ?? 3} />}
        <DateInput label="Day" hideLabel value={date || today} max={today} onChange={pickDate} />
        {isPast ? <Button variant="secondary" onClick={() => pickDate('')}>Back to today</Button> : null}
        {!isPast && sound ? <span className="break-sound muted"><Volume2 size={16} aria-hidden="true" /> Sound is on</span> : null}
        {!isPast && !sound ? <Button variant="danger" icon={<VolumeX size={16} />} onClick={enableSound}>Sound is off. Turn on</Button> : null}
      </div>
      <DataTable
        label="Breaks"
        columns={columnsFor(isPast, board?.limitMs || 3_600_000)}
        rows={rows}
        rowKey={(row) => row.userId}
        rowTone={(row) => (!isPast && row.alerts.length ? 'danger' : undefined)}
        rowName={(row) => row.name}
        actions={isPast ? undefined : (row) => [
          row.startedAt && row.status !== 'shift_over' && { key: 'shift', label: 'Change shift', icon: CalendarClock, onClick: () => setChanging(row) },
        ]}
        loading={!board && !error}
        empty={isPast
          ? { title: 'No breaks recorded', description: 'Nobody started a shift on this day.' }
          : { title: 'No PCs added yet', description: 'Open Manage PCs to add the first one.' }}
      />
      {changing ? (
        <ChangeShift
          row={changing}
          shifts={board?.shifts || []}
          onClose={() => setChanging(null)}
          onSaved={() => {
            setChanging(null);
            reload.current();
          }}
        />
      ) : null}
    </>
  );
}
