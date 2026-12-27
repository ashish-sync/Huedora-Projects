/** Page the contact person opens from "Give feedback" on WhatsApp: five star ratings, once per camp. */
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Star } from 'lucide-react';
import { campFeedbackApi } from '../executor/campExecuteApi.js';
import { RATINGS, STAR_WORDS } from './feedbackRatings.js';
import '../executor/campExecute.css';
import './campFeedbackPage.css';

const COMMENT_MAX = 1000;

function StarRating({ rating, value, missing, disabled, onChange }) {
  const { key, label, hint } = rating;
  return (
    <fieldset id={`rating-${key}`} className={`camp-feedback__rating${missing ? ' is-missing' : ''}`} disabled={disabled}>
      <legend>{label}</legend>
      <p className="camp-feedback__hint">{hint}</p>
      <div className="camp-feedback__stars">
        {STAR_WORDS.map((word, i) => {
          const stars = i + 1;
          return (
            <label key={word} className={stars <= (value || 0) ? 'is-on' : ''}>
              <input
                type="radio"
                name={key}
                value={stars}
                checked={value === stars}
                aria-label={`${stars} ${stars === 1 ? 'star' : 'stars'}, ${word}`}
                onChange={() => onChange(stars)}
              />
              <Star size={34} aria-hidden="true" />
            </label>
          );
        })}
        <span className="camp-feedback__word" aria-hidden="true">{value ? STAR_WORDS[value - 1] : ''}</span>
      </div>
      {missing ? <p className="camp-feedback__missing">Please choose a rating.</p> : null}
    </fieldset>
  );
}

export default function CampFeedbackPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [ratings, setRatings] = useState({});
  const [comment, setComment] = useState('');
  const [name, setName] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [justSent, setJustSent] = useState(false);
  const thanks = useRef(null);

  useEffect(() => {
    let active = true;
    campFeedbackApi.load(token)
      .then((next) => { if (active) setData(next); })
      .catch((err) => { if (active) setLoadError(err.message || 'This feedback link is not valid.'); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => { if (justSent) thanks.current?.focus(); }, [justSent]);

  const missing = RATINGS.filter(({ key }) => !ratings[key]);

  async function submit(event) {
    event.preventDefault();
    setTried(true);
    setError('');
    if (missing.length) {
      const first = document.getElementById(`rating-${missing[0].key}`);
      first?.scrollIntoView?.({ block: 'center' });
      first?.querySelector('input')?.focus({ preventScroll: true });
      return;
    }
    setBusy(true);
    try {
      setData(await campFeedbackApi.submit(token, { ratings, comment, name }));
      setJustSent(true);
    } catch (err) {
      if (err.code === 'ALREADY_ANSWERED') setData((prev) => ({ ...prev, status: 'answered' }));
      else setError(err.message || 'Could not send your feedback. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <div className="camp-execute__center">
        <p role={loadError ? 'alert' : undefined}>{loadError || 'Loading…'}</p>
      </div>
    );
  }

  const { camp, status } = data;
  return (
    <div className="camp-execute camp-feedback">
      <main className="camp-execute__body">
        <img className="camp-feedback__logo" src="/brand/tylo-logo-small.jpg" alt="TYLO" width={140} height={48} />
        <section className="camp-execute__card">
          <h1 className="camp-execute__section-title">How was the service at this camp?</h1>
          <dl className="camp-feedback__camp">
            <div><dt>Doctor</dt><dd>Dr. {camp.doctorName}</dd></div>
            <div><dt>Clinic Date</dt><dd>{camp.date}</dd></div>
            <div><dt>Booking ID</dt><dd>{camp.bookingId}</dd></div>
          </dl>
        </section>
        {status === 'answered' ? (
          <section className="camp-execute__card" role="status" ref={thanks} tabIndex={-1}>
            <h2 className="camp-execute__section-title">Thank you</h2>
            <p className="camp-feedback__note">
              {justSent ? 'Your feedback has been sent. It helps us improve our camps.' : 'Feedback for this camp has already been given.'}
            </p>
          </section>
        ) : (
          <form className="camp-feedback__form" noValidate onSubmit={submit}>
            <section className="camp-execute__card">
              {RATINGS.map((rating) => (
                <StarRating
                  key={rating.key}
                  rating={rating}
                  value={ratings[rating.key]}
                  missing={tried && !ratings[rating.key]}
                  disabled={busy}
                  onChange={(stars) => setRatings((prev) => ({ ...prev, [rating.key]: stars }))}
                />
              ))}
            </section>
            <section className="camp-execute__card camp-feedback__texts">
              <label>
                <span>Comment (optional)</span>
                <textarea rows={3} maxLength={COMMENT_MAX} value={comment} disabled={busy} onChange={(e) => setComment(e.target.value)} />
              </label>
              <label>
                <span>Your name (optional)</span>
                <input type="text" maxLength={100} autoComplete="name" value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
              </label>
            </section>
            {error ? <div className="camp-execute__error" role="alert">{error}</div> : null}
            <button type="submit" className="camp-execute__btn primary" disabled={busy}>{busy ? 'Sending…' : 'Send feedback'}</button>
          </form>
        )}
      </main>
    </div>
  );
}
