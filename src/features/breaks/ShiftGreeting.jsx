import { useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import ModalShell from '../../components/ui/ModalShell.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { api } from '../../shared/api.js';
import { istTodayIso } from '../../shared/istTime.js';
import ZenIcon from '../zen/components/ZenIcon.jsx';
import ShiftPicker from './ShiftPicker.jsx';
import { greetingFor, quoteFor } from './greetings.js';
import './breaks.css';

/** Zen's hello on the first visit of the day, with a button to start the shift. */
export default function ShiftGreeting({ name, shifts, suggested, onDone }) {
  const [shift, setShift] = useState(suggested);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const firstName = String(name || '').trim().split(/\s+/)[0];

  async function start() {
    setBusy(true);
    setError('');
    try {
      await api('/breaks/start', { method: 'POST', body: { shift } });
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <ModalShell onClose={onDone} closeOnOverlayClick={false} labelledBy="shift-greeting-title" panelClassName="modal-card shift-greeting">
      <span className="shift-greeting__zen"><ZenIcon size={34} /></span>
      <h2 id="shift-greeting-title">{greetingFor()}{firstName ? `, ${firstName}` : ''}!</h2>
      <p>Have a wonderful day.</p>
      <p className="shift-greeting__quote">{quoteFor(istTodayIso())}</p>
      <ShiftPicker label="Your shift today" shifts={shifts} value={shift} onChange={setShift} disabled={busy} />
      <FeedbackAlerts error={error} />
      <div className="shift-greeting__actions">
        <Button variant="secondary" onClick={onDone} disabled={busy}>Not now</Button>
        <Button onClick={start} loading={busy} loadingText="Starting…">Start my shift</Button>
      </div>
    </ModalShell>
  );
}
