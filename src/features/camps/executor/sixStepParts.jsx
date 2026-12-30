/** Shared pieces of the six-step Activity Form: page frame, fields and buttons. */
import { createContext, useContext, useEffect, useId, useRef } from 'react';
import { AlertCircle, Check, ChevronLeft, CircleHelp, LoaderCircle, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { useOptionalZen } from '../../zen/ZenContext.jsx';
import { ReopenedNote } from './FormStateNotes.jsx';
import { STEP_NAMES } from './stepNames.js';

/** { saveState, busy, error } for whichever screen is open. */
export const FormStatus = createContext({ saveState: 'saved', busy: false, error: '' });

const SAVE_LABELS = { saved: 'Saved', saving: 'Saving…', failed: 'Not saved' };

export function Shell({ step, title, onBack, close = false, foot, children }) {
  const { saveState, busy, error, reopenReason } = useContext(FormStatus);
  const zen = useOptionalZen();
  const headingRef = useRef(null);
  const mainRef = useRef(null);
  const status = busy && saveState !== 'failed' ? 'saving' : saveState;

  // Each screen starts at the top, and screen readers hear its name.
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { if (error) mainRef.current?.scrollTo?.({ top: 0, behavior: 'smooth' }); }, [error]);

  return (
    <div className="camp-execute six-step">
      <header className="six-step__header">
        <div className="six-step__bar">
          {onBack ? (
            <button type="button" className="six-step__icon" aria-label={close ? 'Close' : 'Back'} onClick={onBack}>
              {close ? <X size={22} aria-hidden="true" /> : <ChevronLeft size={24} aria-hidden="true" />}
            </button>
          ) : <span />}
          <div className="six-step__heading">
            <h1 ref={headingRef} tabIndex={-1}>{title || STEP_NAMES[step - 1]}</h1>
            <p>Step {step} of 6</p>
          </div>
          <span className={`six-step__save is-${status}`} role="status">
            {status === 'saved' ? <Check size={14} aria-hidden="true" /> : null}
            {status === 'failed' ? <AlertCircle size={14} aria-hidden="true" /> : null}
            {SAVE_LABELS[status]}
          </span>
          {zen ? (
            <button type="button" className="six-step__icon" aria-label="Help" onClick={zen.openDrawer}>
              <CircleHelp size={22} aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <ol className="six-step__progress" aria-label="Progress">
          {STEP_NAMES.map((name, index) => (
            <li key={name} className={index < step ? 'is-on' : ''} aria-current={index === step - 1 ? 'step' : undefined}>
              <span className="sr-only">{name}</span>
            </li>
          ))}
        </ol>
      </header>
      <main ref={mainRef} className="six-step__main">
        {error ? <Notice title={error} /> : null}
        {reopenReason ? <div className="camp-execute__reopened" role="status"><ReopenedNote reason={reopenReason} /></div> : null}
        {children}
      </main>
      <footer className="six-step__footer">{foot}</footer>
    </div>
  );
}

export function Notice({ title, children }) {
  return (
    <div className="six-step__notice" role="alert">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function Card({ title, action, className = '', children, ...rest }) {
  return (
    <section className={`six-step__card ${className}`.trim()} {...rest}>
      {title ? <div className="six-step__card-head"><h2>{title}</h2>{action}</div> : null}
      {children}
    </section>
  );
}

/** Bottom button. `missing` says what is still needed; the button is off until it is empty. */
export function MainButton({ missing = '', working = '', icon: Icon, children, disabled, type = 'button', ...rest }) {
  return (
    <button type={type} className="six-step__btn is-main" disabled={Boolean(disabled || missing || working)} {...rest}>
      {working ? <LoaderCircle className="six-step__spin" size={20} aria-hidden="true" /> : null}
      {!working && !missing && Icon ? <Icon size={20} aria-hidden="true" /> : null}
      <span>{working || missing || children}</span>
    </button>
  );
}

export function SideButton({ icon: Icon, children, ...rest }) {
  return (
    <button type="button" className="six-step__btn is-side" {...rest}>
      {Icon ? <Icon size={20} aria-hidden="true" /> : null}
      <span>{children}</span>
    </button>
  );
}

export function LinkButton({ icon: Icon, danger = false, children, ...rest }) {
  return (
    <button type="button" className={`six-step__link${danger ? ' is-danger' : ''}`} {...rest}>
      {Icon ? <Icon size={18} aria-hidden="true" /> : null}
      <span>{children}</span>
    </button>
  );
}

export function Done({ children = 'Done' }) {
  return <span className="six-step__done"><Check size={14} aria-hidden="true" />{children}</span>;
}

export function Field({ label, hint, wrong = false, optional = false, children }) {
  const id = useId();
  return (
    <div className="six-step__field">
      <label htmlFor={id}>{label}{optional ? ' (optional)' : ''}</label>
      {children(id)}
      {hint ? <p className={`six-step__text${wrong ? ' is-wrong' : ''}`} role={wrong ? 'alert' : undefined}>{hint}</p> : null}
    </div>
  );
}

export function PhoneField({ label, hint, value, onChange }) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="six-step__phone">
          <span aria-hidden="true">+91</span>
          <input
            id={id}
            type="tel"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            // A pasted +91 or 0 in front is dropped.
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '');
              onChange(digits.length > 10 ? digits.replace(/^(0|91)+/, '').slice(0, 10) : digits);
            }}
          />
        </div>
      )}
    </Field>
  );
}

/** One-tap choice. `multi` keeps a list. */
export function Choice({ label, options, value, onChange, optional = false, multi = false }) {
  const id = useId();
  const picked = multi ? (Array.isArray(value) ? value : []) : value;
  return (
    <div className="six-step__field" role="group" aria-labelledby={id}>
      <span id={id} className="six-step__label">{label}{optional ? ' (optional)' : ''}</span>
      <div className="six-step__choice">
        {options.map((option) => {
          const { key, name } = typeof option === 'string' ? { key: option, name: option } : option;
          const on = multi ? picked.includes(key) : picked === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              onClick={() => {
                if (multi) onChange(on ? picked.filter((item) => item !== key) : [...picked, key]);
                else onChange(on && optional ? '' : key);
              }}
            >
              {name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Count with minus and plus; can also be typed. Blank stays blank until someone enters it. */
export function Stepper({ label, name = label, value, onChange }) {
  const count = Number(value) || 0;
  return (
    <Field label={label}>
      {(id) => (
        <div className="six-step__stepper">
          <button type="button" aria-label={`Less: ${name}`} disabled={value !== '' && count <= 0} onClick={() => onChange(String(Math.max(0, count - 1)))}>
            <Minus size={20} aria-hidden="true" />
          </button>
          <input id={id} inputMode="numeric" autoComplete="off" placeholder="–" value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 5))} />
          <button type="button" aria-label={`More: ${name}`} onClick={() => onChange(String(count + 1))}>
            <Plus size={20} aria-hidden="true" />
          </button>
        </div>
      )}
    </Field>
  );
}

/** The photo is on the phone but not sent yet. */
export function HeldNotice({ what, busy, onRetry }) {
  return (
    <Notice title={`${what} not sent yet`}>
      <p>It is kept on this page. Try again when the signal is better.</p>
      <SideButton icon={RotateCcw} disabled={busy} onClick={onRetry}>Send again</SideButton>
    </Notice>
  );
}
