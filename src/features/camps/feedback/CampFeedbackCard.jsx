/** On a completed camp: whether the client was asked for feedback, and what they answered. */
import { useEffect, useState } from 'react';
import { formatDateTime } from '../../../shared/dateFormat.js';
import { campApi } from '../campOpsApi.js';
import { RATINGS, isLow } from './feedbackRatings.js';

const starsText = (n) => `${n} ${n === 1 ? 'star' : 'stars'}`;

function statusText(row) {
  if (row.status === 'skipped') return 'Not requested: this contact person was asked about a later camp on the same day.';
  if (row.status === 'notSent') return 'The feedback request could not be sent on WhatsApp.';
  if (row.expiresAt && row.expiresAt <= new Date().toISOString()) return `No answer. The link expired on ${formatDateTime(row.expiresAt)}.`;
  return `Requested on ${formatDateTime(row.requestedAt)}. No answer yet.`;
}

export function CampFeedbackCard({ campId }) {
  const [row, setRow] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setRow(null);
    setFailed(false);
    campApi.feedback(campId)
      .then((res) => { if (active) setRow(res.data?.data || null); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [campId]);

  if (failed) return <p className="camp-feedback-card__failed" role="alert">Could not load the client’s feedback. Reload the page to try again.</p>;
  if (!row) return null;
  return (
    <section className="form-card camp-feedback-card" aria-labelledby="camp-feedback-title">
      <h3 id="camp-feedback-title">Client feedback</h3>
      {row.status === 'answered' ? (
        <>
          <dl className="camp-feedback-card__ratings">
            {RATINGS.map(({ key, label }) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd className={isLow(row.ratings[key]) ? 'is-low' : ''}>{starsText(row.ratings[key])}</dd>
              </div>
            ))}
          </dl>
          {row.comment ? <p className="camp-feedback-card__comment">“{row.comment}”</p> : null}
          <p className="muted">
            {[row.responderName || row.contactName, row.contactPhone, formatDateTime(row.submittedAt)].filter(Boolean).join(' · ')}
          </p>
        </>
      ) : <p className="muted">{statusText(row)}</p>}
    </section>
  );
}
