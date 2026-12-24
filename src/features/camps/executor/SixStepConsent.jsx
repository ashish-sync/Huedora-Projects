/** Steps 3 and 4 of the six-step Activity Form: doctor or other person's consent, then patients and their tests. */
import { useEffect, useRef, useState } from 'react';
import { Check, Eye, FileCheck, FileText, Pencil, Plus, RotateCcw, Send, Smartphone, Trash2, Upload, UserRound } from 'lucide-react';
import { evaluateShowWhen, validateFieldValue } from '../../masters/formFieldRuntime.js';
import { campExecuteApi } from './campExecuteApi.js';
import {
  Card, Choice, Done, Field, HeldNotice, LinkButton, MainButton, Notice, PhoneField, Shell, SideButton,
} from './sixStepParts.jsx';

const RESEND_WAIT_S = 30;
const REFRESH_MS = 15000;
export const isAgreed = (consent) => ['verified', 'paper', 'on_record'].includes(consent?.status);
const agreedText = (consent) => ({
  paper: `Signed paper form (${consent.paperReason})`,
  on_record: 'Consent on record',
}[consent.status] || 'Consent received by code');

/** While someone still has to answer their link, check now and then, only when the page is in view. */
function useConsentRefresh(waiting, refresh) {
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [waiting, refresh]);
}

/** Phone number, or a reason for a signed paper form. */
function PhoneOrPaper({ label, hint, reasons, mobile, reason, paper, onMobile, onReason, onPaper }) {
  return (
    <>
      {paper
        ? <Choice label="Why a signed paper form?" options={reasons} value={reason} onChange={onReason} />
        : <PhoneField label={label} hint={hint} value={mobile} onChange={onMobile} />}
      <LinkButton icon={paper ? Smartphone : FileText} onClick={() => { onPaper(!paper); onMobile(''); onReason(''); }}>
        {paper ? 'Use a WhatsApp number' : 'No phone? Use a signed paper form'}
      </LinkButton>
    </>
  );
}

/** Code box plus the ways out when no code arrives. Checks the code as soon as six digits are in. */
function CodeEntry({ token, consent, reasons, busy, run, onAgreed, children }) {
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState('');
  const [paper, setPaper] = useState(false);
  const [wait, setWait] = useState(0);
  const inputRef = useRef(null);
  const failed = consent.delivery === 'failed';

  useEffect(() => {
    if (!wait) return undefined;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function check(value) {
    const result = await run(() => campExecuteApi.verifyConsent(token, consent.id, value), { quiet: true });
    if (result.ok) {
      onAgreed?.(result.data);
      return;
    }
    setWrong(result.error);
    // Select it, so typing again replaces the wrong code.
    setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select(); }, 0);
  }

  return (
    <>
      {failed ? <Notice title="WhatsApp link not sent"><p>We could not reach {consent.mobileMasked}.</p></Notice> : null}
      {consent.codeLocked ? <Notice title="Too many wrong codes"><p>Send a new link to get a new code.</p></Notice> : null}
      {!failed && !consent.codeLocked ? (
        <Field label="6-digit code">
          {(id) => (
            <>
              <input
                id={id}
                ref={inputRef}
                className="six-step__code"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                placeholder="000000"
                value={code}
                readOnly={busy}
                aria-invalid={Boolean(wrong)}
                aria-describedby={wrong ? `${id}-wrong` : undefined}
                onChange={(e) => {
                  const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setCode(next);
                  setWrong('');
                  if (next.length === 6 && next !== code) check(next);
                }}
              />
              {wrong ? <p id={`${id}-wrong`} className="six-step__wrong" role="alert">{wrong}</p> : null}
            </>
          )}
        </Field>
      ) : null}
      {paper ? (
        <Choice
          label="Why a signed paper form?"
          options={reasons}
          value=""
          onChange={async (reason) => {
            const result = await run(() => campExecuteApi.paperConsent(token, consent.id, reason));
            if (result.ok) onAgreed?.(result.data);
          }}
        />
      ) : null}
      <div className="six-step__links">
        <LinkButton
          icon={RotateCcw}
          disabled={busy || wait > 0}
          onClick={async () => {
            const result = await run(() => campExecuteApi.resendConsent(token, consent.id));
            if (result.ok) {
              setCode('');
              setWrong('');
              setWait(RESEND_WAIT_S);
            }
          }}
        >
          {wait ? `Link sent. Send again in ${wait} s` : 'Send link again'}
        </LinkButton>
        {children}
        <LinkButton icon={FileText} aria-expanded={paper} onClick={() => setPaper(!paper)}>
          {paper ? 'Cancel paper form' : 'Use a signed paper form'}
        </LinkButton>
      </div>
    </>
  );
}

export function ConsentStep({ token, camp, fieldConsent, busy, run, refresh, onBack, onNext }) {
  const consent = fieldConsent.campConsent;
  const [role, setRole] = useState('doctor');
  // Shown on the first step already, so it is typed only when the camp has no doctor name.
  const campDoctor = String(camp.doctorName || '').trim();
  // 'fmr' is the stored key for anyone other than the doctor; people see "Others".
  const [names, setNames] = useState({ doctor: campDoctor, fmr: '' });
  const [mobile, setMobile] = useState('');
  const [paper, setPaper] = useState(false);
  const [reason, setReason] = useState('');
  const [changing, setChanging] = useState(false);
  const waiting = consent?.status === 'sent' && !changing;
  useConsentRefresh(waiting, refresh);

  const frame = { step: 3, onBack };
  if (isAgreed(consent)) {
    return (
      <Shell key="done" {...frame} foot={<MainButton disabled={busy} onClick={onNext}>Continue to Patients</MainButton>}>
        <Card title={consent.name} action={<Done>Agreed</Done>}>
          <p className="six-step__text">{consent.role === 'fmr' ? 'Others' : 'Doctor'}. {agreedText(consent)}.</p>
          {consent.status === 'on_record' ? (
            <p className="six-step__text">
              Valid till {consent.validTill}.<br />
              {consent.delivery === 'failed' ? 'No code needed. Please tell the doctor, as our WhatsApp message was not sent.' : 'No code needed. We are telling the doctor about this camp on WhatsApp.'}
            </p>
          ) : null}
        </Card>
      </Shell>
    );
  }
  if (waiting) {
    const needsNewLink = consent.codeLocked || consent.delivery === 'failed';
    return (
      <Shell key="code" {...frame} foot={<MainButton missing={busy ? '' : needsNewLink ? 'Send the link again' : 'Enter the 6-digit code'} working={busy ? 'Checking…' : ''} />}>
        <Card title={`Ask ${consent.name} for the code`}>
          {!needsNewLink ? <p className="six-step__text">WhatsApp link sent to {consent.mobileMasked}. They tap “I agree” to see the code.</p> : null}
          <CodeEntry key={consent.id} token={token} consent={consent} reasons={fieldConsent.paperReasons} busy={busy} run={run} onAgreed={onNext}>
            <LinkButton icon={UserRound} onClick={() => setChanging(true)}>Change person or number</LinkButton>
          </CodeEntry>
        </Card>
      </Shell>
    );
  }

  const name = names[role];
  const missing = (!name.trim() && 'Enter the name') || (paper ? !reason && 'Choose a reason' : mobile.length !== 10 && 'Enter the WhatsApp number') || '';
  async function submit(e) {
    e.preventDefault();
    if (missing || busy) return;
    const result = await run(() => campExecuteApi.requestConsent(token, { role, name, mobile, paperReason: reason }));
    if (!result.ok) return;
    setChanging(false);
    setMobile('');
    setPaper(false);
    setReason('');
    // A yearly consent stays on screen, so the worker sees why no code was asked.
    const saved = result.data?.fieldConsent?.campConsent;
    if (isAgreed(saved) && saved.status !== 'on_record') onNext();
  }
  return (
    <Shell
      key="ask"
      {...frame}
      foot={(
        <MainButton type="submit" form="consent-form" missing={missing} working={busy ? 'Sending…' : ''} icon={paper ? Check : Send}>
          {paper ? 'Save paper consent' : 'Send consent link'}
        </MainButton>
      )}
    >
      {consent?.status === 'declined' ? (
        <Notice title={`${consent.name} did not agree`}><p>Ask someone else who can agree, or call your camp coordinator.</p></Notice>
      ) : null}
      <form id="consent-form" noValidate onSubmit={submit}>
        <Card>
          <Choice label="Who is giving consent?" options={[{ key: 'doctor', name: 'Doctor' }, { key: 'fmr', name: 'Others' }]} value={role} onChange={(next) => { if (next !== role) { setRole(next); setMobile(''); } }} />
          {role === 'doctor' && campDoctor ? <h2>{campDoctor}</h2> : (
            <Field label={role === 'fmr' ? 'Name' : 'Doctor’s name'}>
              {(id) => <input id={id} maxLength={120} autoComplete="off" value={name} onChange={(e) => setNames({ ...names, [role]: e.target.value })} />}
            </Field>
          )}
          <PhoneOrPaper
            label="WhatsApp number"
            reasons={fieldConsent.paperReasons}
            {...{ mobile, reason, paper }}
            onMobile={setMobile}
            onReason={setReason}
            onPaper={setPaper}
          />
        </Card>
      </form>
      {!paper ? (
        <Card title="What happens next">
          <ul className="six-step__ticks">
            <li>They get a link on WhatsApp</li>
            <li>They read it and tap “I agree”</li>
            <li>They tell you a 6-digit code</li>
          </ul>
          {role === 'doctor' ? <p className="six-step__text">If the doctor agreed in the last 12 months, no code is needed.</p> : null}
        </Card>
      ) : null}
    </Shell>
  );
}

function AddPatient({ token, fieldConsent, busy, run, onClose, onAdded }) {
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [mobile, setMobile] = useState('');
  const [paper, setPaper] = useState(false);
  const [reason, setReason] = useState('');
  const child = age !== '' && Number(age) < 18;
  const missing = (age === '' && 'Enter the age')
    || (Number(age) > 120 && 'Check the age')
    || (!gender && 'Choose the gender')
    || (paper ? !reason && 'Choose a reason' : mobile.length !== 10 && 'Enter the WhatsApp number')
    || '';
  return (
    <Shell
      step={4}
      title="Add patient"
      close
      onBack={onClose}
      foot={(
        <MainButton type="submit" form="patient-form" missing={missing} working={busy ? 'Sending…' : ''} icon={paper ? Check : Send}>
          {paper ? 'Save paper consent' : 'Send consent link'}
        </MainButton>
      )}
    >
      <form
        id="patient-form"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (missing || busy) return;
          const result = await run(() => campExecuteApi.addPatient(token, { age, gender, mobile, paperReason: reason }), { addsPatient: true });
          if (result.ok) onAdded(result.data);
        }}
      >
        <Card>
          <Field label="Age in years">
            {(id) => <input id={id} inputMode="numeric" autoComplete="off" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} />}
          </Field>
          <Choice label="Gender" options={fieldConsent.genders} value={gender} onChange={setGender} />
          <PhoneOrPaper
            label={child ? 'Parent or guardian’s WhatsApp number' : 'WhatsApp number'}
            hint={child ? 'Under 18: a parent or guardian must agree.' : 'No WhatsApp? Use a family member’s number.'}
            reasons={fieldConsent.paperReasons}
            {...{ mobile, reason, paper }}
            onMobile={setMobile}
            onReason={setReason}
            onPaper={setPaper}
          />
        </Card>
      </form>
    </Shell>
  );
}

const hasValue = (value) => (Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== '' && value !== false);
const INPUT_TYPES = { date: 'date', time: 'time', phone: 'tel', email: 'email', url: 'url' };

/** One test field from the programme's Activity Form. */
/** "Allowed: -10 to 10" for a number with limits set in Form Master. */
function rangeText({ min, max }) {
  if (hasValue(min) && hasValue(max)) return `Allowed: ${min} to ${max}`;
  if (hasValue(min)) return `Allowed: ${min} or more`;
  return hasValue(max) ? `Allowed: ${max} or less` : '';
}

function TestField({ field, value, onChange }) {
  const options = Array.isArray(field.options) ? field.options : [];
  const optional = !field.required;
  if (field.type === 'checkbox') {
    return <Choice label={field.label} optional={optional} options={[{ key: true, name: 'Yes' }, { key: false, name: 'No' }]} value={value === 'true' ? true : value} onChange={(next) => onChange(next === '' ? undefined : next)} />;
  }
  if (field.type === 'checkbox_group') return <Choice multi label={field.label} optional={optional} options={options} value={value} onChange={onChange} />;
  if (field.type === 'radio' || (field.type === 'select' && options.length <= 4)) {
    return <Choice label={field.label} optional={optional} options={options} value={value ?? ''} onChange={onChange} />;
  }
  const number = field.type === 'number' || field.type === 'currency';
  const text = String(value ?? '');
  // Phone number pads often have no minus key, so results that can be negative get their own.
  const canBeNegative = number && !(Number(field.min) >= 0 && hasValue(field.min));
  const range = number ? rangeText(field) : '';
  const wrong = Boolean(range) && text !== '' && text !== '-' && Boolean(validateFieldValue(field, value));
  return (
    <Field label={field.label} hint={[range, field.helpText].filter(Boolean).join('. ')} wrong={wrong} optional={optional}>
      {(id) => {
        if (field.type === 'select') {
          return (
            <select id={id} value={text} onChange={(e) => onChange(e.target.value)}>
              <option value="">Select</option>
              {options.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          );
        }
        if (field.type === 'textarea') return <textarea id={id} rows={3} maxLength={field.maxLength || undefined} value={text} onChange={(e) => onChange(e.target.value)} />;
        if (!number) return <input id={id} type={INPUT_TYPES[field.type] || 'text'} maxLength={field.maxLength || undefined} value={text} onChange={(e) => onChange(e.target.value)} />;
        const negative = text.startsWith('-');
        const digits = (raw) => raw.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1');
        return (
          <div className="six-step__number">
            {canBeNegative ? (
              <button type="button" aria-pressed={negative} aria-label={`${field.label}: minus value`} onClick={() => onChange(negative ? text.slice(1) : `-${text}`)}>
                {negative ? '−' : '+'}
              </button>
            ) : null}
            <input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={wrong}
              value={text.replace('-', '')}
              onChange={(e) => onChange(`${canBeNegative && (negative || e.target.value.startsWith('-')) ? '-' : ''}${digits(e.target.value)}`)}
            />
          </div>
        );
      }}
    </Field>
  );
}

function RemovePatient({ token, patient, busy, run, onRemoved }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <LinkButton danger icon={Trash2} onClick={() => setAsking(true)}>Remove patient {patient.serial}</LinkButton>;
  return <ConfirmRemove {...{ token, patient, busy, run, onRemoved }} onKeep={() => setAsking(false)} />;
}

function ConfirmRemove({ token, patient, busy, run, onRemoved, onKeep }) {
  return (
    <Notice title={`Remove patient ${patient.serial}?`}>
      <p>Their details, results and test report are erased.</p>
      <div className="six-step__pair">
        <SideButton onClick={onKeep}>Keep</SideButton>
        <MainButton
          disabled={busy}
          onClick={async () => {
            const result = await run(() => campExecuteApi.removePatient(token, patient.id));
            if (result.ok) onRemoved?.();
          }}
        >
          Remove
        </MainButton>
      </div>
    </Notice>
  );
}

function PatientTests({ token, patient, fieldConsent, busy, run, onClose, onAddNext }) {
  const [values, setValues] = useState(() => Object.fromEntries((patient.tests || []).map((row) => [row.key, row.value])));
  const fields = fieldConsent.testFields.filter((field) => !field.showWhen || evaluateShowWhen(field.showWhen, values));
  const isEmpty = (value) => !hasValue(value) || value === '-';
  const empty = fields.find((field) => field.required && isEmpty(values[field.key]));
  const wrong = fields.find((field) => !isEmpty(values[field.key]) && validateFieldValue(field, values[field.key]));
  let missing = '';
  if (empty) missing = `Add ${empty.label}`;
  else if (wrong) missing = `Check ${wrong.label}`;
  async function save(then) {
    const clean = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '-'));
    const result = await run(() => campExecuteApi.savePatientTests(token, patient.id, clean));
    if (result.ok) then();
  }
  return (
    <Shell
      step={4}
      title={`Patient ${patient.serial} tests`}
      close
      onBack={onClose}
      foot={missing || busy ? <MainButton missing={missing} working={busy ? 'Saving…' : ''} /> : (
        <>
          <SideButton onClick={() => save(onAddNext)}>Save, add next</SideButton>
          <MainButton onClick={() => save(onClose)}>Save</MainButton>
        </>
      )}
    >
      <Card title={`${patient.age}, ${patient.gender}`} action={<Done>{patient.consent.status === 'paper' ? 'Paper consent' : 'Consent received'}</Done>}>
        {fields.map((field) => (
          <TestField key={field.key} field={field} value={values[field.key]} onChange={(value) => setValues((prev) => ({ ...prev, [field.key]: value }))} />
        ))}
      </Card>
      <RemovePatient token={token} patient={patient} busy={busy} run={run} onRemoved={onClose} />
    </Shell>
  );
}

const showValue = (value) => (value === true ? 'Yes' : value === false ? 'No' : Array.isArray(value) ? value.join(', ') : String(value).replace(/^-(?=\d)/, '−'));

/** One patient who has agreed: edit tests, add or see the test report, remove. */
function PatientRow({ token, patient, reportRule, busy, run, viewUrl, held, sendReport, dropHeldReport, onEdit }) {
  /** '' | 'report' | 'remove' */
  const [panel, setPanel] = useState('');
  const inputRef = useRef(null);
  const { serial, report } = patient;
  const toggle = (name) => setPanel((now) => (now === name ? '' : name));
  const pick = () => inputRef.current?.click();
  return (
    <li>
      <div className="six-step__row">
        <span className={`six-step__num${patient.complete ? ' is-done' : ''}`} aria-hidden="true">{serial}</span>
        <strong>{patient.age}, {patient.gender}</strong>
        <button type="button" className="six-step__icon is-brand" aria-label={`${patient.tested ? 'Edit' : 'Add'} patient ${serial} tests`} onClick={onEdit}><Pencil size={20} aria-hidden="true" /></button>
        {report || reportRule !== 'off' ? <button
          type="button"
          className={`six-step__icon ${report ? 'is-ok' : 'is-brand'}`}
          aria-label={report ? `Patient ${serial} test report added` : `Upload patient ${serial} test report`}
          aria-expanded={report ? panel === 'report' : undefined}
          disabled={busy || Boolean(held)}
          onClick={() => (report ? toggle('report') : pick())}
        >
          {report ? <FileCheck size={20} aria-hidden="true" /> : <Upload size={20} aria-hidden="true" />}
        </button> : null}
        <button type="button" className="six-step__icon is-danger" aria-label={`Remove patient ${serial}`} aria-expanded={panel === 'remove'} onClick={() => toggle('remove')}><Trash2 size={20} aria-hidden="true" /></button>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setPanel('');
          sendReport(patient, file);
        }}
      />
      <p className="six-step__text">
        {patient.tested ? patient.tests.map((row) => `${row.label} ${showValue(row.value)}`).join(' · ') : 'Tests not added'}
      </p>
      {patient.tested && !patient.complete && held?.id !== patient.id ? <p className="six-step__text is-wrong">Test report needed</p> : null}
      {held?.id === patient.id ? <HeldNotice what="Test report" busy={busy} onRetry={() => sendReport(patient, held.file)} /> : null}
      {panel === 'report' && report ? (
        <div className="six-step__report">
          <a className="six-step__link" href={viewUrl(report)} target="_blank" rel="noopener noreferrer"><Eye size={18} aria-hidden="true" /><span>View report</span></a>
          <LinkButton icon={Upload} disabled={busy} onClick={pick}>Replace</LinkButton>
          <LinkButton danger icon={Trash2} disabled={busy} onClick={async () => { if ((await run(() => campExecuteApi.removePatientReport(token, patient.id))).ok) setPanel(''); }}>Delete</LinkButton>
        </div>
      ) : null}
      {panel === 'remove' ? <ConfirmRemove {...{ token, patient, busy, run }} onKeep={() => setPanel('')} onRemoved={() => { if (held?.id === patient.id) dropHeldReport(); }} /> : null}
    </li>
  );
}

export function PatientsStep({ token, fieldConsent, busy, run, refresh, onBack, onNext, viewUrl, sendReport, heldReport, dropHeldReport }) {
  const { patients } = fieldConsent;
  /** '' = list, 'add' = new patient, else the id of the patient whose tests are open. */
  const [view, setView] = useState('');
  /** A slow reply must not pull someone away from a screen they opened meanwhile. */
  const leave = (from, to) => setView((now) => (now === from ? to : now));
  const newestFirst = [...patients].reverse();
  const waiting = newestFirst.filter((patient) => !isAgreed(patient.consent));
  const agreed = newestFirst.filter((patient) => isAgreed(patient.consent));
  const untested = agreed.find((patient) => !patient.tested);
  const noReport = agreed.find((patient) => patient.tested && !patient.complete);
  const complete = patients.filter((patient) => patient.complete).length;
  const open = patients.find((patient) => patient.id === view);
  useConsentRefresh(waiting.some((patient) => patient.consent?.status === 'sent') && !view, refresh);

  const shared = { token, fieldConsent, busy, run };
  if (view === 'add') {
    return (
      <AddPatient
        {...shared}
        onClose={() => setView('')}
        onAdded={(data) => {
          // Paper consent is complete at once, so go straight to the tests.
          const added = data?.fieldConsent?.patients?.at(-1);
          leave('add', added && isAgreed(added.consent) && !added.tested ? added.id : '');
        }}
      />
    );
  }
  if (open && isAgreed(open.consent)) {
    return <PatientTests key={open.id} {...shared} patient={open} onClose={() => leave(open.id, '')} onAddNext={() => leave(open.id, 'add')} />;
  }

  let main = <MainButton disabled={busy} onClick={onNext}>Continue to Items</MainButton>;
  if (heldReport) main = <MainButton missing="Send the report first" />;
  else if (!patients.length) main = <SideButton disabled={busy} onClick={onNext}>No patients</SideButton>;
  else if (untested) main = <MainButton onClick={() => setView(untested.id)}>Add patient {untested.serial} tests</MainButton>;
  else if (noReport) main = <MainButton missing={`Add patient ${noReport.serial} report`} />;
  else if (waiting.length) main = <MainButton missing={`Finish patient ${waiting[waiting.length - 1].serial}`} />;
  const Add = patients.length ? SideButton : MainButton;

  return (
    <Shell
      step={4}
      onBack={onBack}
      foot={(
        <>
          {patients.length ? null : main}
          <Add icon={Plus} disabled={busy} aria-label="Add patient" onClick={() => setView('add')}>{patients.length ? 'Add' : 'Add patient'}</Add>
          {patients.length ? <div className="six-step__wide">{main}</div> : null}
        </>
      )}
    >
      {!patients.length ? (
        <Card title="No patients yet"><p className="six-step__text">Add each patient before you test them. Each one must agree first.</p></Card>
      ) : null}
      {waiting.map((patient) => (
        <Card key={patient.id} className="is-current" aria-label={`Patient ${patient.serial}`} title={`Patient ${patient.serial}: ${patient.age}, ${patient.gender}`}>
          {patient.consent?.status === 'declined' ? (
            <Notice title={`Patient ${patient.serial} did not agree`}><p>Do not test this patient. Remove the entry to continue.</p></Notice>
          ) : null}
          {patient.consent?.status === 'sent' ? (
            <>
              {patient.consent.delivery !== 'failed' ? <p className="six-step__text">Link sent to {patient.consent.mobileMasked}. Ask for the code.</p> : null}
              <CodeEntry token={token} consent={patient.consent} reasons={fieldConsent.paperReasons} busy={busy} run={run} onAgreed={() => leave('', patient.id)} />
            </>
          ) : null}
          <RemovePatient token={token} patient={patient} busy={busy} run={run} />
        </Card>
      ))}
      {agreed.length ? (
        <Card title="Patients" action={<Done>{complete} of {patients.length} done</Done>}>
          <ul className="six-step__rows">
            {agreed.map((patient) => (
              <PatientRow key={patient.id} reportRule={fieldConsent.testReport} {...{ token, patient, busy, run, viewUrl, sendReport, dropHeldReport }} held={heldReport} onEdit={() => setView(patient.id)} />
            ))}
          </ul>
        </Card>
      ) : null}
    </Shell>
  );
}
