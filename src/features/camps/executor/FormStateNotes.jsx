/** What the HCW reads when the Activity Form is locked, and when staff have reopened it. */
import { useState } from 'react';

export function ReopenedNote({ reason }) {
  return <p><strong>Your coordinator reopened this form.</strong> {reason} Correct it, then submit again.</p>;
}

export function LockedNote({ closed = false, noSelfie = false, checkReopened }) {
  const [checking, setChecking] = useState(false);
  const [stillLocked, setStillLocked] = useState(false);
  if (closed) return <p>Your coordinator has closed this camp. Nothing more is needed from you.</p>;

  async function check() {
    setChecking(true);
    // When it is open again, the page reloads the form and this note goes away.
    if (!await checkReopened()) {
      setStillLocked(true);
      setChecking(false);
    }
  }

  return (
    <div className="camp-execute__locked">
      <p>You have submitted this form, so it cannot be changed.</p>
      <p>{noSelfie ? 'The GPS Selfie is missing. Ask your coordinator to reopen the form.' : 'If something is wrong, ask your coordinator to reopen it.'}</p>
      <button type="button" className="camp-execute__check-again" disabled={checking} onClick={check}>
        {checking ? 'Checking…' : 'Check if it is open again'}
      </button>
      {stillLocked && !checking ? <p role="status">Not reopened yet.</p> : null}
    </div>
  );
}
