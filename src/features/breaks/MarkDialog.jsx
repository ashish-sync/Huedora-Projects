import { useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import { DateInput } from '../../components/ui/DateInput.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import ModalShell from '../../components/ui/ModalShell.jsx';
import { api } from '../../shared/api.js';
import ChoiceList from './ChoiceList.jsx';

const FOR_PERSON = [
  { id: 'absent', label: 'Absent' },
  { id: 'leave', label: 'On leave' },
  { id: 'holiday', label: 'Holiday' },
  { id: 'none', label: 'Clear the mark' },
];
const FOR_ALL = [
  { id: 'holiday', label: 'Holiday for everyone' },
  { id: 'none', label: 'Not a holiday' },
];

/** Marks one person absent, on leave or on holiday, or the whole office on holiday when `person` is empty. */
export default function MarkDialog({ person, current, date, onClose, onSaved }) {
  const [mark, setMark] = useState(person ? current || 'absent' : 'holiday');
  const [from, setFrom] = useState(date);
  const [to, setTo] = useState(date);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function changeFrom(next) {
    setFrom(next);
    if (next > to) setTo(next);
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      const { data } = await api('/breaks/marks', { method: 'PUT', body: { userId: person?.userId || 'all', mark, from, to } });
      onSaved(data.skipped ? `Saved. ${data.skipped} day${data.skipped === 1 ? ' was' : 's were'} left as Present because work was recorded.` : 'Saved.');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <ModalShell onClose={onClose} title={person ? `Mark attendance for ${person.name}` : 'Office holiday'} panelClassName="modal-card mark-dialog">
      <ChoiceList label="Mark as" choices={person ? FOR_PERSON : FOR_ALL} value={mark} onChange={setMark} disabled={busy} />
      <div className="mark-dates">
        <DateInput label="From" value={from} onChange={changeFrom} disabled={busy} />
        <DateInput label="To" value={to} min={from} onChange={setTo} disabled={busy} />
      </div>
      <p className="muted">
        {person ? 'If they come in anyway, the day counts as Present.' : 'Shifts do not start on a holiday. Anyone already working that day stays Present.'}
      </p>
      <FeedbackAlerts error={error} />
      <div className="mark-dialog__actions">
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button onClick={save} loading={busy} disabled={!from || !to}>Save</Button>
      </div>
    </ModalShell>
  );
}
