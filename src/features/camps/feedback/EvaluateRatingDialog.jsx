/** An Admin's view on one rating below 4. The client's stars stay as given. */
import { useState } from 'react';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import { formatDateTime, formatTime } from '../../../shared/dateFormat.js';
import { campApi } from '../campOpsApi.js';
import { RATINGS } from './feedbackRatings.js';

const minutesText = (n) => `${n} ${n === 1 ? 'minute' : 'minutes'}`;

function arrivalText({ startTime, inTime, minutes } = {}) {
  if (minutes == null) return `${startTime ? `Start ${formatTime(startTime)}` : 'Start time not recorded'}, ${inTime ? `HCW in ${formatTime(inTime)}` : 'HCW In time not recorded'}`;
  const result = minutes > 0 ? `${minutesText(minutes)} late` : minutes < 0 ? `${minutesText(-minutes)} early` : 'on time';
  return `Start ${formatTime(startTime)}, HCW in ${formatTime(inTime)}: ${result}`;
}

export function EvaluateRatingDialog({ row, rating, onSaved, onClose }) {
  const saved = row.evaluations?.[rating];
  const { label } = RATINGS.find(({ key }) => key === rating);
  const [result, setResult] = useState(saved?.result ?? null);
  const [note, setNote] = useState(saved?.note || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const options = [
    ['valid', 'Valid', 'The client’s rating is fair.'],
    ['notValid', 'Not valid', 'Our records do not support it.'],
    ...(saved ? [['', 'Remove evaluation', 'Go back to not evaluated.']] : []),
  ];

  async function save() {
    if (result === 'notValid' && !note.trim()) { setError('Please say why this rating is not valid.'); return; }
    setSaving(true);
    setError('');
    try {
      const res = await campApi.evaluateFeedback(row.id, { rating, result, note: result ? note.trim() : '' });
      onSaved(res.data.data);
    } catch (err) {
      setError(err.message || 'Could not save the evaluation');
      setSaving(false);
    }
  }

  return (
    <ConfirmDialog open title={`Evaluate rating: ${label}`} confirmLabel="Save" confirmVariant="primary" loading={saving} confirmDisabled={result == null} onConfirm={save} onCancel={onClose}>
      <dl className="rating-evaluation__facts">
        <div><dt>Client’s rating</dt><dd>{row.ratings[rating]} out of 5 (stays the same)</dd></div>
        <div><dt>Camp</dt><dd>{[row.campId, row.hcwName].filter(Boolean).join(', ')}</dd></div>
        {rating === 'punctuality' ? <div><dt>Our records</dt><dd>{arrivalText(row.arrival)}</dd></div> : null}
      </dl>
      <fieldset className="rating-evaluation__options">
        <legend className="field-label">Is this rating fair?</legend>
        {options.map(([value, name, hint]) => (
          <label key={name}>
            <input type="radio" name="rating-evaluation" checked={result === value} disabled={saving} onChange={() => { setResult(value); setError(''); }} />
            <span><strong>{name}</strong> {hint}</span>
          </label>
        ))}
      </fieldset>
      {result ? (
        <label className="field">
          <span className="field-label">{result === 'notValid' ? 'Reason (required)' : 'Note (optional)'}</span>
          <textarea rows={3} maxLength={500} value={note} disabled={saving} onChange={(e) => { setNote(e.target.value); setError(''); }} />
        </label>
      ) : null}
      {error ? <p className="rating-evaluation__error" role="alert">{error}</p> : null}
      {saved ? <p className="muted">{`Last evaluated by ${saved.byName || 'an Admin'} on ${formatDateTime(saved.at)}`}</p> : null}
    </ConfirmDialog>
  );
}
