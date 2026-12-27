import { useState } from 'react';
import { campApi } from '../campOpsApi.js';

/** It is unclear how a completed camp went. The coordinator's answer decides the client's feedback message. */
export function FeedbackCheckNotice({ camp, campId, onSettled }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const answer = async (result) => {
    setBusy(true);
    setError('');
    try {
      const res = await campApi.feedbackCheck(campId, result);
      onSettled(res.data?.data || res.data);
    } catch (err) {
      setError(err?.message || 'Could not save this. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="camp-start-time-notice">
      <span>
        {camp.feedbackCheckReason}. Did the client have a problem at this camp? “Had a problem” sends them an apology with the
        feedback request. Without an answer, the request goes out one day after the camp was marked complete.
      </span>
      <button type="button" className="btn secondary btn-sm" disabled={busy} onClick={() => answer('ok')}>No problem</button>
      <button type="button" className="btn secondary btn-sm" disabled={busy} onClick={() => answer('problem')}>Had a problem</button>
      {error ? <span role="alert">{error}</span> : null}
    </div>
  );
}
