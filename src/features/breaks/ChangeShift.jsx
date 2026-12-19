import { useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import ModalShell from '../../components/ui/ModalShell.jsx';
import { api } from '../../shared/api.js';
import ShiftPicker from './ShiftPicker.jsx';

/** Corrects a shift someone picked by mistake. */
export default function ChangeShift({ row, shifts, onClose, onSaved }) {
  const [shift, setShift] = useState(row.shiftId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setBusy(true);
    setError('');
    try {
      await api('/breaks/shift', { method: 'PUT', body: { userId: row.userId, shift } });
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <ModalShell onClose={onClose} title={`Change shift for ${row.name}`} panelClassName="modal-card shift-change">
      <ShiftPicker label="Today's shift" shifts={shifts} value={shift} onChange={setShift} disabled={busy} />
      <p className="muted">Only break time inside the new shift will count.</p>
      <FeedbackAlerts error={error} />
      <div className="shift-greeting__actions">
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button onClick={save} loading={busy} disabled={shift === row.shiftId}>Save shift</Button>
      </div>
    </ModalShell>
  );
}
