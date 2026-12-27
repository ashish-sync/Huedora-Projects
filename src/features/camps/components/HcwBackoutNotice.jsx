import { useState } from 'react';
import { formatDateTime } from '../../../shared/dateFormat.js';
import { campApi } from '../campOpsApi.js';

/** The HCW said on WhatsApp that they cannot attend. The coordinator replaces them, or confirms they are still coming. */
export function HcwBackoutNotice({ camp, campId, disabled = false, onSettled }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await campApi.hcwStillComing(campId);
      onSettled(res.data?.data || res.data);
    } catch (err) {
      setError(err?.message || 'Could not save this. Please try again.');
      setBusy(false);
    }
  };

  const { at, words } = camp.hcwBackout || {};
  return (
    <div className="camp-start-time-notice">
      <span>
        The Health Care Worker said on WhatsApp that they cannot attend{at ? ` (${formatDateTime(at)})` : ''}{words ? `: “${words}”.` : '.'}
        {' '}Assign someone else, cancel the camp, or confirm that they are still coming. The contact person is told nothing until then.
      </span>
      {disabled ? null : (
        <button type="button" className="btn secondary btn-sm" disabled={busy} onClick={confirm}>
          {busy ? 'Saving…' : 'Still coming'}
        </button>
      )}
      {error ? <span role="alert">{error}</span> : null}
    </div>
  );
}
