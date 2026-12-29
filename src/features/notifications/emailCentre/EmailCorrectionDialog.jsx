import { useEffect, useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import CloseButton from '../../../components/ui/CloseButton.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import Input from '../../../components/ui/Input.jsx';
import ModalShell from '../../../components/ui/ModalShell.jsx';
import { api } from '../../../shared/api.js';
import { formatTime } from '../../../shared/dateFormat.js';
import { emailCount } from './tabs.js';

const EMPTY = { mistake: '', wrong: [], message: '', sendTo: '', sendToName: '', resend: false, reason: '' };

export function correctionMessage({ emails, heldUntil }) {
  return heldUntil
    ? `${emailCount(emails)} ready. ${emails === 1 ? 'It leaves' : 'They leave'} at ${formatTime(heldUntil)}; you can still cancel until then.`
    : `${emailCount(emails)} on the way.`;
}

/** What each person gets, in one or two sentences. */
export function correctionPlan(info, form) {
  const people = [...info.to, ...info.cc];
  const now = info.now ? [...info.now.to, ...info.now.cc] : [];
  if (form.mistake === 'content') {
    if (info.kind !== 'mis') return `${people.join(', ')} will be asked to ignore the first email${form.message.trim() ? ' and get your corrected text' : ''}.`;
    const left = people.filter((email) => !now.includes(email));
    return `A new MIS for the same dates goes to ${now.join(', ')}, asking them to ignore the first one.${left.length ? ` ${left.join(', ')} will only be asked to ignore the first one.` : ''}`;
  }
  if (!form.wrong.length) return '';
  const asked = `${form.wrong.join(', ')} will be asked to delete it.`;
  if (info.kind === 'mis' && form.resend) {
    const keep = people.filter((email) => !form.wrong.includes(email));
    return `${asked} The MIS goes to ${now.filter((email) => !keep.includes(email)).join(', ') || 'nobody new yet'}.`;
  }
  return form.sendTo.trim() ? `${asked} ${form.sendTo.trim()} gets the message.` : asked;
}

function Choice({ checked, onChange, title, hint, disabled }) {
  return (
    <label className={`ecx-choice${checked ? ' is-active' : ''}`}>
      <input type="radio" name="ecx-mistake" checked={checked} disabled={disabled} onChange={onChange} />
      <span><strong>{title}</strong><span className="muted">{hint}</span></span>
    </label>
  );
}

/** Corrects a sent email: people are asked to ignore or delete it, and the right version goes out. */
export default function EmailCorrectionDialog({ id, onClose, onDone }) {
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (fields) => setForm((old) => ({ ...old, ...fields }));

  useEffect(() => {
    setInfo(null);
    setForm(EMPTY);
    setError('');
    if (!id) return undefined;
    let open = true;
    api(`/email-center/deliveries/${id}/correction`)
      .then(({ data }) => {
        if (!open) return;
        setInfo(data);
        const people = [...data.to, ...data.cc];
        set({ message: data.message || '', wrong: people.length === 1 ? people : [] });
      })
      .catch((e) => open && setError(e.message));
    return () => { open = false; };
  }, [id]);

  if (!id) return null;
  const people = info ? [...info.to, ...info.cc] : [];
  const mis = info?.kind === 'mis';
  const content = form.mistake === 'content';
  const wrongPerson = form.mistake === 'recipient';
  const needsNewMis = mis && (content || (wrongPerson && form.resend));
  const blocked = needsNewMis && info.problem;
  const ready = info && form.mistake && form.reason.trim().length >= 5 && !blocked
    && (content ? info.kind !== 'typed' || form.message.trim() : form.wrong.length > 0);
  const plan = info && form.mistake && !blocked ? correctionPlan(info, form) : '';

  const submit = async (event) => {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      // The text box starts with the first email's words; for a wrong person it is only used when someone else gets it.
      const { data } = await api(`/email-center/deliveries/${id}/correct`, { method: 'POST', body: form });
      onDone?.(data);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell open onClose={busy ? undefined : onClose} titleId="ecx-correct-title" panelClassName="modal-card ecx-detail ecx-correct">
      <form className="ecx-correct__form" onSubmit={submit}>
        <header className="ecx-detail__head">
          <h2 id="ecx-correct-title">Sent by mistake</h2>
          <CloseButton onClick={onClose} />
        </header>
        <p className="muted">An email that has arrived cannot be taken back. You can ask people to ignore or delete it, and send the right one.</p>
        {error ? <FeedbackBanner>{error}</FeedbackBanner> : null}
        {!info && !error ? <p className="muted" role="status">Loading…</p> : null}
        {info ? (
          <>
            {info.practiceTo ? <FeedbackBanner variant="info">Practice site: every email from here comes to you, not to the client.</FeedbackBanner> : null}
            <fieldset className="ecx-fieldset" disabled={busy}>
              <legend>What went wrong?</legend>
              <Choice title="Wrong content" hint="The right people got it, but something in it was wrong." checked={content} onChange={() => set({ mistake: 'content' })} />
              <Choice title="Wrong person" hint="Someone got it who should not have." checked={wrongPerson} onChange={() => set({ mistake: 'recipient' })} />
            </fieldset>

            {wrongPerson ? (
              <fieldset className="ecx-fieldset" disabled={busy}>
                <legend>Who should not have received it?</legend>
                {people.map((email) => (
                  <label key={email} className="ecx-check-row">
                    <input
                      type="checkbox"
                      checked={form.wrong.includes(email)}
                      onChange={(e) => set({ wrong: e.target.checked ? [...form.wrong, email] : form.wrong.filter((one) => one !== email) })}
                    />
                    <span>{email}</span>
                  </label>
                ))}
              </fieldset>
            ) : null}

            {mis && wrongPerson ? (
              <label className="ecx-check-row">
                <input type="checkbox" checked={form.resend} disabled={busy} onChange={(e) => set({ resend: e.target.checked })} />
                <span>Also send this MIS to the right person (change the SPOC in Client Master, or the MIS, first)</span>
              </label>
            ) : null}
            {mis && content && !blocked ? (
              <p className="muted">Fix the mistake first, in the camps or in the MIS. The new one is made from what is saved now.</p>
            ) : null}
            {blocked ? <FeedbackBanner variant="warning">{info.problem}</FeedbackBanner> : null}

            {info.kind === 'typed' && wrongPerson ? (
              <div className="ecx-grid-2">
                <Input label="Right person's email (optional)" type="email" value={form.sendTo} disabled={busy} onChange={(e) => set({ sendTo: e.target.value })} />
                <Input label="Their name" value={form.sendToName} disabled={busy} onChange={(e) => set({ sendToName: e.target.value })} />
              </div>
            ) : null}
            {!mis && (content || (info.kind === 'typed' && form.sendTo.trim())) && form.mistake ? (
              <label className="field">
                <span>{info.kind !== 'typed' ? 'Correct information (optional)' : content ? 'Corrected message' : 'Message to the right person'}</span>
                <textarea className="field-input" rows={5} maxLength={5000} value={form.message} disabled={busy} onChange={(e) => set({ message: e.target.value })} />
              </label>
            ) : null}
            {info.isDocument && form.mistake ? (
              <p className="muted">To send the right document, correct it in Document One and email it from there. The link in the first email still opens.</p>
            ) : null}

            <Input label="Reason, for your records" value={form.reason} maxLength={500} disabled={busy} onChange={(e) => set({ reason: e.target.value })} hint="At least 5 characters. The client does not see it." />
            {plan ? <p className="ecx-correct__plan" aria-live="polite">{plan}</p> : null}
          </>
        ) : null}
        <footer className="ecx-detail__foot">
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Close</Button>
          <Button type="submit" loading={busy} disabled={!ready}>Send correction</Button>
        </footer>
      </form>
    </ModalShell>
  );
}
