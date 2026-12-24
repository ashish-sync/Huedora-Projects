import { useEffect, useMemo, useRef, useState } from 'react';
import ModalShell from '../../../components/ui/ModalShell.jsx';
import Button from '../../../components/ui/Button.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import { useDebouncedValue } from '../../../shared/useDebouncedValue.js';
import { whatsappApi } from '../whatsappApi.js';
import {
  CONSENT_BASIS_OPTIONS,
  RECIPIENT_SOURCE_LABEL,
  checkPhoneInput,
  newIdempotencyKey,
  purposeOf,
  templateFieldCounts,
  templateFieldLabels,
  templatePreview,
  templateTitle,
  templateValueError,
  windowRemaining,
} from '../whatsappUtils.js';
import CloseButton from '../../../components/ui/CloseButton.jsx';
import MessagePreview from './MessagePreview.jsx';

const templateKey = (t) => `${t.name}|${t.language}`;

/**
 * Individual message composer (Phase 1).
 * Recipient: Contact Directory search, or an external number (needs whatsapp:send-external and
 * a consent attestation). Content: approved template with values, or free text inside the
 * 24-hour reply window. One idempotency key per compose action, so a retried POST never
 * sends twice.
 */
export default function ComposeMessageDialog({
  open,
  onClose,
  onSent,
  templates = [],
  canSendExternal = false,
  initialRecipient = null,
}) {
  const [mode, setMode] = useState('directory');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 300);
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState(null);
  const [phone, setPhone] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [kind, setKind] = useState('template');
  const [tplKey, setTplKey] = useState('');
  const [params, setParams] = useState([]);
  const [headerParams, setHeaderParams] = useState([]);
  const [text, setText] = useState('');
  const [basis, setBasis] = useState('');
  const [evidence, setEvidence] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [touched, setTouched] = useState(false);
  const keyRef = useRef(newIdempotencyKey());
  const startedFor = useRef(null);

  const usable = useMemo(() => templates.filter((t) => t.usable), [templates]);
  const template = usable.find((t) => templateKey(t) === tplKey) || null;
  const counts = templateFieldCounts(template);
  const purpose = purposeOf(template);
  const bodyLabels = templateFieldLabels(template?.analysis?.bodyText);
  const headerLabels = templateFieldLabels(template?.analysis?.headerText);

  useEffect(() => {
    if (!open) return;
    keyRef.current = newIdempotencyKey();
    setError('');
    setTouched(false);
    setSending(false);
    setText('');
    setTplKey('');
    setParams([]);
    setHeaderParams([]);
    setBasis('');
    setEvidence('');
    if (initialRecipient?.waContactId) {
      setMode('conversation');
      setSelected(initialRecipient);
    } else {
      setMode(initialRecipient?.phone ? 'phone' : 'directory');
      setSelected(initialRecipient?.contactId ? initialRecipient : null);
      setQuery('');
      setPhone(initialRecipient?.phone || '');
      setPreview(null);
    }
    // Keyed on the id, not the object, so a parent re-render never wipes the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialRecipient?.waContactId, initialRecipient?.contactId, initialRecipient?.phone]);

  // Directory search
  useEffect(() => {
    if (!open || mode !== 'directory' || selected) return undefined;
    const q = debouncedQuery.trim();
    if (q.length < 2) {
      setResults([]);
      return undefined;
    }
    let cancelled = false;
    setSearching(true);
    whatsappApi
      .searchRecipients(q)
      .then((res) => !cancelled && setResults(res.data || []))
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setSearching(false));
    return () => {
      cancelled = true;
    };
  }, [open, mode, debouncedQuery, selected]);

  const phoneCheck = checkPhoneInput(phone);
  const debouncedPhone = useDebouncedValue(phoneCheck.ok ? phoneCheck.value : '', 400);

  const recipientTo = useMemo(() => {
    if (mode === 'conversation' && selected?.waContactId) return { waContactId: selected.waContactId };
    if (mode === 'directory' && selected?.contactId) return { contactId: selected.contactId };
    if (mode === 'phone' && debouncedPhone) return { phone: debouncedPhone };
    return null;
  }, [mode, selected, debouncedPhone]);

  // Server-side preview: who is this, is the reply window open, is consent needed?
  useEffect(() => {
    if (!open || !recipientTo) {
      setPreview(null);
      return undefined;
    }
    let cancelled = false;
    setPreviewLoading(true);
    whatsappApi
      .previewRecipient({ to: recipientTo, purpose })
      .then((res) => {
        if (cancelled) return;
        setPreview(res.data);
        // Writing freely is easier, so a new recipient starts there whenever WhatsApp allows it.
        const isNew = startedFor.current !== recipientTo;
        startedFor.current = recipientTo;
        setKind((k) => (!res.data.canSendText ? 'template' : isNew ? 'text' : k));
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setPreviewLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open, recipientTo, purpose]);

  useEffect(() => {
    setParams(Array.from({ length: counts.body }, (_, i) => params[i] || ''));
    setHeaderParams(Array.from({ length: counts.header }, (_, i) => headerParams[i] || ''));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tplKey, counts.body, counts.header]);

  const isExternal = preview?.recipientSource === 'external';
  const needsAttestation = kind === 'template' && Boolean(preview?.needsAttestation);
  const paramErrors = params.map(templateValueError);
  const headerErrors = headerParams.map(templateValueError);
  const attestationError = needsAttestation
    ? (!basis ? 'Choose how they agreed' : evidence.trim().length < 5 ? 'Describe the consent (at least 5 characters)' : '')
    : '';

  const blockReason = !preview
    ? ''
    : kind === 'text'
      ? (preview.canSendText ? '' : preview.textBlockedReason)
      : (preview.canSendTemplate || preview.templateBlockedCode === 'CONSENT_REQUIRED' ? '' : preview.templateBlockedReason);

  const contentError = kind === 'template'
    ? (!template ? 'Choose a template' : [...paramErrors, ...headerErrors].find(Boolean) || '')
    : (!text.trim() ? 'Write a message' : '');

  const canSubmit = Boolean(preview) && !blockReason && !contentError && !attestationError && !sending;

  async function submit(event) {
    event?.preventDefault?.();
    setTouched(true);
    if (!canSubmit || !recipientTo) return;
    setSending(true);
    setError('');
    const body = {
      to: recipientTo,
      type: kind,
      purpose: kind === 'text' ? 'service' : purpose,
      ...(kind === 'text'
        ? { text: text.trim() }
        : { template: { name: template.name, language: template.language, params, headerParams } }),
      ...(needsAttestation ? { attestation: { basis, evidence: evidence.trim() } } : {}),
    };
    try {
      const res = await whatsappApi.send(body, keyRef.current);
      keyRef.current = newIdempotencyKey();
      onSent?.(res.data);
    } catch (e) {
      // 422 = policy block (recorded server-side); a new attempt needs a new key.
      if (e.status === 422 || e.status === 409) keyRef.current = newIdempotencyKey();
      setError(e.message);
    } finally {
      setSending(false);
    }
  }

  const shown = (values, labels) => values.map((v, i) => v.trim() || `[${labels[i]}]`);
  const tplPreview = template ? templatePreview(template, { params: shown(params, bodyLabels), headerParams: shown(headerParams, headerLabels) }) : null;
  const remaining = windowRemaining(preview?.serviceWindowExpiresAt);

  return (
    <ModalShell open={open} onClose={onClose} titleId="wa-compose-title" panelClassName="modal-card wa-compose">
      <form onSubmit={submit} noValidate>
        <header className="wa-compose__head">
          <h2 id="wa-compose-title" className="wa-compose__title">{mode === 'conversation' ? 'Send a template' : 'New WhatsApp message'}</h2>
          <CloseButton onClick={onClose} />
        </header>

        <FeedbackBanner variant="error">{error}</FeedbackBanner>

        {mode !== 'conversation' && (
          <div className="wa-segmented" role="tablist" aria-label="Recipient type">
            <button type="button" role="tab" aria-selected={mode === 'directory'} className={mode === 'directory' ? 'is-active' : ''}
              onClick={() => { setMode('directory'); setPreview(null); }}>
              Contact Directory
            </button>
            <button type="button" role="tab" aria-selected={mode === 'phone'} className={mode === 'phone' ? 'is-active' : ''}
              onClick={() => { setMode('phone'); setSelected(null); setPreview(null); }}>
              Mobile number
            </button>
          </div>
        )}

        <section className="wa-compose__section" aria-label="Recipient">
          {mode === 'conversation' && (
            <p className="wa-recipient-chip">To: <strong>{selected?.displayName || 'This conversation'}</strong></p>
          )}
          {mode === 'directory' && !selected && (
            <label className="wa-field">
              <span>Search by name, organisation or number</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Asha or 98765"
                autoComplete="off"
              />
              {searching && <small className="wa-muted">Searching…</small>}
              {results.length > 0 && (
                <ul className="wa-results" role="listbox" aria-label="Matching contacts">
                  {results.map((r) => (
                    <li key={r.contactId}>
                      <button
                        type="button"
                        role="option"
                        aria-selected="false"
                        disabled={!r.hasValidPhone}
                        onClick={() => setSelected(r)}
                      >
                        <strong>{r.name}</strong>
                        <span>{[r.profession || r.category, r.organization, r.city].filter(Boolean).join(' · ')}</span>
                        <span className="wa-muted">
                          {r.hasValidPhone ? r.phoneMasked : 'No valid mobile number'}
                          {r.optedOut ? ' · opted out' : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {!searching && debouncedQuery.trim().length >= 2 && results.length === 0 && (
                <small className="wa-muted">No matching contacts.</small>
              )}
            </label>
          )}
          {mode === 'directory' && selected && (
            <p className="wa-recipient-chip">
              To: <strong>{selected.name}</strong> <span className="wa-muted">{selected.phoneMasked}</span>
              <button type="button" className="wa-link" onClick={() => { setSelected(null); setPreview(null); }}>Change</button>
            </p>
          )}
          {mode === 'phone' && (
            <label className="wa-field">
              <span>Mobile number</span>
              <input
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile or +country code"
                autoComplete="off"
                aria-invalid={touched && !phoneCheck.ok}
              />
              {preview?.displayName ? <small className="wa-muted">{preview.displayName}</small> : null}
              {phone && !phoneCheck.ok && <small className="wa-error">{phoneCheck.message}</small>}
            </label>
          )}

          {previewLoading && <p className="wa-muted">Checking recipient…</p>}
          {preview && (
            <div className="wa-recipient-facts">
              <span className={`wa-pill wa-pill--${preview.recipientSource}`}>{RECIPIENT_SOURCE_LABEL[preview.recipientSource]}</span>
              {preview.windowOpen
                ? <span className="wa-pill wa-pill--ok">You can write freely for {remaining}</span>
                : <span className="wa-pill">Approved template only</span>}
              {preview.contact?.optedOut && <span className="wa-pill wa-pill--error">Opted out of updates</span>}
            </div>
          )}
          {isExternal && !canSendExternal && (
            <FeedbackBanner variant="warning">
              This number is not in the Contact Directory. Add them to the directory first, or ask an admin for
              “Send to External Numbers” access.
            </FeedbackBanner>
          )}
        </section>

        {preview && (
          <section className="wa-compose__section" aria-label="Message">
            <div className="wa-segmented" role="tablist" aria-label="Message type">
              <button type="button" role="tab" aria-selected={kind === 'template'} className={kind === 'template' ? 'is-active' : ''} onClick={() => setKind('template')}>
                Template
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={kind === 'text'}
                className={kind === 'text' ? 'is-active' : ''}
                onClick={() => setKind('text')}
                disabled={!preview.canSendText}
                title={preview.canSendText ? '' : 'Only within 24 hours of their last message'}
              >
                Write a message
              </button>
            </div>

            {kind === 'template' && (
              <>
                  <label className="wa-field">
                    <span>Template</span>
                    <select value={tplKey} onChange={(e) => setTplKey(e.target.value)}>
                      <option value="">Choose an approved template…</option>
                      {usable.map((t) => (
                        <option key={templateKey(t)} value={templateKey(t)}>
                          {templateTitle(t.name)}{t.category === 'MARKETING' ? ' (marketing)' : ''}{t.language.startsWith('en') ? '' : ` (${t.language})`}
                        </option>
                      ))}
                    </select>
                    {usable.length === 0 && <small className="wa-muted">No template can be sent yet. Meta is still reviewing them, or they need a refresh in the Templates tab.</small>}
                  </label>

                {headerParams.map((v, i) => (
                  <label key={`h${i}`} className="wa-field">
                    <span>{headerLabels[i] || `Value ${i + 1}`}</span>
                    <input value={v} maxLength={1024} onChange={(e) => setHeaderParams((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))} />
                    {touched && headerErrors[i] && <small className="wa-error">{headerErrors[i]}</small>}
                  </label>
                ))}
                {params.map((v, i) => (
                  <label key={`b${i}`} className="wa-field">
                    <span>{bodyLabels[i] || `Value ${i + 1}`}</span>
                    <input value={v} maxLength={1024} onChange={(e) => setParams((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))} />
                    {touched && paramErrors[i] && <small className="wa-error">{paramErrors[i]}</small>}
                  </label>
                ))}

                {tplPreview && <MessagePreview {...tplPreview} />}
              </>
            )}

            {kind === 'text' && (
              <label className="wa-field">
                <span>Message</span>
                <textarea rows={4} maxLength={4096} value={text} onChange={(e) => setText(e.target.value)} />
                <small className="wa-muted">Put *stars* around words to make them bold.</small>
              </label>
            )}

            {needsAttestation && (
              <fieldset className="wa-attest">
                <legend>Permission to message this number</legend>
                <label className="wa-field">
                  <span>How did they agree to WhatsApp messages?</span>
                  <select value={basis} onChange={(e) => setBasis(e.target.value)}>
                    <option value="">Choose…</option>
                    {CONSENT_BASIS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
                <label className="wa-field">
                  <span>Note</span>
                  <input value={evidence} maxLength={500} onChange={(e) => setEvidence(e.target.value)} placeholder="e.g. Signed form at Pune camp, 12 Dec" />
                </label>
                <small className="wa-muted">Kept in the consent log with your name, as the DPDP Act requires.</small>
                {touched && attestationError && <small className="wa-error">{attestationError}</small>}
              </fieldset>
            )}

            {blockReason && <FeedbackBanner variant="warning">{blockReason}</FeedbackBanner>}
            {touched && contentError && <p className="wa-error">{contentError}</p>}
          </section>
        )}

        <footer className="wa-compose__actions">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={sending} loadingText="Sending…" disabled={!preview || Boolean(blockReason) || sending}>
            Send
          </Button>
        </footer>
      </form>
    </ModalShell>
  );
}
