import { useEffect, useState } from 'react';
import AdaptiveSelect from '../../../components/ui/AdaptiveSelect.jsx';
import Button from '../../../components/ui/Button.jsx';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import Input from '../../../components/ui/Input.jsx';
import { TimeInput } from '../../../components/ui/TimeInput.jsx';
import { api } from '../../../shared/api.js';
import ClientMisPreview from './ClientMisPreview.jsx';
import { coveredProgrammes, draftBody, draftError, emailsToText, toggle } from './clientMisDraft.js';

function Check({ checked, onChange, children, disabled }) {
  return (
    <label className="ecx-check-row">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

function Section({ title, hint, children }) {
  return (
    <section className="card ecx-card">
      <header className="ecx-card__head">
        <div>
          <h3>{title}</h3>
          {hint ? <span className="muted">{hint}</span> : null}
        </div>
      </header>
      {children}
    </section>
  );
}

const choices = (items) => items.map((item) => <option key={item.id} value={item.id}>{item.label}</option>);

export default function ClientMisForm({ id, active = false, initial, options, onCancel, onSaved, onDirtyChange }) {
  const [draft, setDraft] = useState(initial);
  const [typed, setTyped] = useState({ toText: emailsToText(initial.extraTo), ccText: emailsToText(initial.cc) });
  const [dirty, setDirty] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  const set = (patch) => {
    setDirty(true);
    setDraft((d) => ({ ...d, ...patch }));
  };
  const setText = (patch) => {
    setDirty(true);
    setTyped((t) => ({ ...t, ...patch }));
  };

  const client = options.clients.find((c) => c._id === draft.clientId);
  const covered = coveredProgrammes(draft, client);
  const withoutSpoc = covered.filter((p) => !p.spocEmails.length);
  const withSpoc = covered.filter((p) => p.spocEmails.length);

  /** Runs `next` with the form's values, or shows what to fix. */
  const withValidDraft = (next) => {
    const problem = draftError(draft, typed);
    setError(problem);
    if (!problem) next(draftBody(draft, typed));
  };

  const save = () => withValidDraft(async (body) => {
    setSaving(true);
    try {
      const res = await api(id ? `/client-mis/${id}` : '/client-mis', { method: id ? 'PUT' : 'POST', body });
      onSaved(res.data);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  });

  return (
    <form
      className="ecx-stack"
      aria-label={id ? 'Edit client MIS' : 'Add client MIS'}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Section title="Client" hint="Only this client's camps are ever included.">
        <div className="ecx-grid-2">
          <label className="field">
            <span>Client</span>
            <AdaptiveSelect
              aria-label="Client"
              value={draft.clientId}
              onChange={(e) => set({ clientId: e.target.value, programIds: [] })}
            >
              <option value="">Choose a client</option>
              {options.clients.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </AdaptiveSelect>
          </label>
        </div>
        {client ? (
          <fieldset className="ecx-fieldset">
            <legend>Programmes</legend>
            <Check checked={!draft.programIds.length} onChange={() => set({ programIds: [] })}>All programmes, including new ones</Check>
            <div className="ecx-mis-choices">
              {client.programmes.map((p) => (
                <Check
                  key={p._id}
                  checked={draft.programIds.includes(p._id)}
                  onChange={() => set({ programIds: toggle(draft.programIds, p._id) })}
                >
                  {p.name}{p.isActive ? '' : ' (inactive)'}
                </Check>
              ))}
            </div>
          </fieldset>
        ) : null}
      </Section>

      <Section title="When" hint="All times are India time.">
        <div className="ecx-mis-grid">
          <label className="field">
            <span>Send</span>
            <AdaptiveSelect aria-label="Send" value={draft.frequency} onChange={(e) => set({ frequency: e.target.value, weekdays: e.target.value === 'weekdays' ? options.defaults.weekdays : [] })}>
              {choices(options.frequencies)}
            </AdaptiveSelect>
          </label>
          {draft.frequency === 'weekly' ? (
            <label className="field">
              <span>Day</span>
              <AdaptiveSelect aria-label="Day" value={draft.weekdays[0] || ''} onChange={(e) => set({ weekdays: e.target.value ? [Number(e.target.value)] : [] })}>
                <option value="">Choose a day</option>
                {choices(options.weekdays)}
              </AdaptiveSelect>
            </label>
          ) : null}
          {draft.frequency === 'monthly' ? (
            <label className="field">
              <span>Day of the month</span>
              <AdaptiveSelect aria-label="Day of the month" value={String(draft.dayOfMonth)} onChange={(e) => set({ dayOfMonth: Number(e.target.value) || 1 })}>
                {Array.from({ length: options.maxDayOfMonth }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
              </AdaptiveSelect>
            </label>
          ) : null}
          <TimeInput label="Time" value={draft.sendTime} onChange={(sendTime) => set({ sendTime })} />
        </div>
        {draft.frequency === 'weekdays' ? (
          <div className="ecx-checks" role="group" aria-label="Days">
            {options.weekdays.map((day) => (
              <Check key={day.id} checked={draft.weekdays.includes(day.id)} onChange={() => set({ weekdays: toggle(draft.weekdays, day.id) })}>
                {day.label}
              </Check>
            ))}
          </div>
        ) : null}
        <p className="muted ecx-empty">Covers the month from the 1st to the day it is sent, plus the upcoming camps of that month.</p>
      </Section>

      <Section title="Sender and recipients" hint={`Emails are sent from ${options.sender.email}, with a hidden copy (BCC) of each to ${options.sender.bcc}.`}>
        <div className="ecx-grid-2">
          <Input label="Sender name" value={draft.fromName} maxLength={60} onChange={(e) => set({ fromName: e.target.value })} />
          <Input
            label="Reply-to"
            value={draft.replyTo}
            placeholder={options.sender.replyTo}
            hint="Replies from the client go here."
            onChange={(e) => set({ replyTo: e.target.value })}
          />
        </div>
        <Check checked={draft.useSpocEmails} onChange={(useSpocEmails) => set({ useSpocEmails })}>
          Send each programme to its own SPOC from Client Master, in a separate email
        </Check>
        {client && draft.useSpocEmails ? (
          withSpoc.length ? (
            <ul className="ecx-mis-shares">
              {withSpoc.map((p) => <li key={p._id}><strong>{p.name}</strong> goes to {p.spocEmails.join(', ')}</li>)}
            </ul>
          ) : <p className="muted ecx-empty">These programmes have no SPOC email yet.</p>
        ) : null}
        {client && draft.useSpocEmails && withoutSpoc.length ? (
          <FeedbackBanner variant="warning">No SPOC email: {withoutSpoc.map((p) => p.name).join(', ')}.</FeedbackBanner>
        ) : null}
        <div className="ecx-grid-2">
          <Input
            label="Send all camps to"
            value={typed.toText}
            placeholder="name@client.com, team@client.com"
            hint="They get every camp in this MIS, in a separate email. Use commas between addresses."
            onChange={(e) => setText({ toText: e.target.value })}
          />
          <Input
            label="CC"
            value={typed.ccText}
            placeholder="manager@client.com"
            hint="Copied on the email with every camp, not on the SPOC emails."
            onChange={(e) => setText({ ccText: e.target.value })}
          />
        </div>
      </Section>

      <Section title="Email">
        <Input
          label="Subject"
          value={draft.subject}
          maxLength={200}
          hint={`You can use ${options.placeholders.map((name) => `{{${name}}}`).join(', ')}.`}
          onChange={(e) => set({ subject: e.target.value })}
        />
        <label className="field">
          <span>Message</span>
          <textarea className="field-input" rows={4} maxLength={2000} value={draft.message} onChange={(e) => set({ message: e.target.value })} />
        </label>
        <div className="ecx-checks">
          <Check checked={draft.includeSummary} onChange={(includeSummary) => set({ includeSummary })}>Show totals in the email</Check>
          <Check checked={draft.attachExcel} onChange={(attachExcel) => set({ attachExcel })}>Attach the Excel file</Check>
        </div>
        {draft.attachExcel ? (
          <fieldset className="ecx-fieldset">
            <legend>Excel columns ({draft.columns.length})</legend>
            <div className="ecx-mis-choices">
              {options.columns.map((column) => (
                <Check key={column.key} checked={draft.columns.includes(column.key)} onChange={() => set({ columns: toggle(draft.columns, column.key) })}>
                  {column.label}
                </Check>
              ))}
            </div>
            <p className="muted ecx-empty">
              The file follows this order. A column you untick and tick again moves to the end. Division and method are
              added when one file has several programmes. Payouts, revenue, chargeable status, HCW phone numbers and typed remarks can&apos;t be sent to a client.
            </p>
            <div>
              <Button variant="secondary" onClick={() => set({ columns: options.defaults.columns })}>Use standard columns</Button>
            </div>
          </fieldset>
        ) : null}
        <div className="ecx-grid-2">
          <label className="field">
            <span>If there are no camps</span>
            <AdaptiveSelect aria-label="If there are no camps" value={draft.whenEmpty} onChange={(e) => set({ whenEmpty: e.target.value })}>
              <option value="send">Send a “no camps” email</option>
              <option value="skip">Don’t send anything</option>
            </AdaptiveSelect>
          </label>
        </div>
      </Section>

      {error ? <FeedbackBanner variant="error">{error}</FeedbackBanner> : null}
      <div className={`ecx-savebar ecx-mis-bar ecx-savebar--sticky${dirty ? ' is-dirty' : ''}`}>
        <span className="muted">{dirty ? 'You have unsaved changes.' : active ? 'This MIS is on. Saved changes apply from the next email.' : 'It is paused until you turn it on from the list.'}</span>
        <div className="ecx-savebar__actions">
          <Button variant="secondary" onClick={() => (dirty ? setLeaving(true) : onCancel())}>Cancel</Button>
          <Button variant="secondary" onClick={() => withValidDraft(setPreview)}>Preview</Button>
          <Button type="submit" loading={saving}>Save MIS</Button>
        </div>
      </div>

      <ClientMisPreview draft={preview} onClose={() => setPreview(null)} />
      <ConfirmDialog
        open={leaving}
        title="Leave without saving?"
        message="Your changes to this MIS will be lost."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        confirmVariant="danger"
        onCancel={() => setLeaving(false)}
        onConfirm={onCancel}
      />
    </form>
  );
}
