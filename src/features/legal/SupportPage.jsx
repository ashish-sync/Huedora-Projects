import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import FilePicker from '../../components/ui/FilePicker.jsx';
import Input from '../../components/ui/Input.jsx';
import FormShell from '../../components/ui/FormShell.jsx';
import { FormGrid } from '../../components/ui/FormLayout.jsx';
import { useAuth } from '../../shared/auth.jsx';
import LegalPageShell from './LegalPageShell.jsx';
import { supportApi } from './supportApi.js';
import { formatDateTime } from '../../shared/dateFormat.js';

const EMPTY = {
  requesterName: '',
  requesterEmail: '',
  requesterPhone: '',
  category: 'general',
  module: 'general',
  subject: '',
  description: '',
};

export default function SupportPage() {
  const { user } = useAuth();
  const [meta, setMeta] = useState({ categories: [], modules: [], supportEmail: 'support@tylo.systems' });
  const [form, setForm] = useState(EMPTY);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [lookupRef, setLookupRef] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupResult, setLookupResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    supportApi.meta()
      .then((data) => {
        if (!cancelled && data) setMeta(data);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      requesterName: prev.requesterName || user.fullName || user.name || '',
      requesterEmail: prev.requesterEmail || user.email || '',
    }));
  }, [user]);

  const selectedCategory = useMemo(
    () => (meta.categories || []).find((c) => c.id === form.category),
    [meta.categories, form.category],
  );
  const needsAuth = Boolean(selectedCategory?.accountSpecific);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit(e) {
    e?.preventDefault?.();
    if (busy) return;
    if (needsAuth && !user) {
      setError('Sign in to submit account-specific support requests.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const data = await supportApi.submit(form, file);
      setResult(data);
      setLookupRef(data.ticketRef || '');
      setLookupEmail(form.requesterEmail);
      setForm((prev) => ({
        ...EMPTY,
        requesterName: user ? (user.fullName || user.name || '') : '',
        requesterEmail: user?.email || '',
        category: 'general',
        module: 'general',
      }));
      setFile(null);
    } catch (err) {
      setError(err?.message || 'Could not submit support request');
    } finally {
      setBusy(false);
    }
  }

  async function onLookup(e) {
    e?.preventDefault?.();
    if (lookupBusy || !lookupRef.trim()) return;
    setLookupBusy(true);
    setLookupError('');
    setLookupResult(null);
    try {
      const data = await supportApi.lookupTicket(lookupRef.trim(), lookupEmail.trim());
      setLookupResult(data);
    } catch (err) {
      setLookupError(err?.message || 'Could not find that ticket');
    } finally {
      setLookupBusy(false);
    }
  }

  return (
    <LegalPageShell title="Support" active="support">
      <h1 className="legal-page__title">Support</h1>
      <p className="legal-page__lede">
        Get help with TYLO ONE — account access, module issues, and security or privacy reports.
        General requests can be submitted without signing in. Account-specific data requests require
        an authenticated session.
      </p>

      <h2>How we can help</h2>
      <ul>
        <li><strong>Account and login</strong> — sign-in failures, password reset flow, locked sessions.</li>
        <li><strong>Technical / module support</strong> — Camp One, Client One, Asset One, Finance, Logistics, and other modules.</li>
        <li><strong>Security and privacy</strong> — report suspected exposure of credentials, PINs, or personal data.</li>
      </ul>
      <p>
        You can also email{' '}
        <a href={`mailto:${meta.supportEmail || 'support@tylo.systems'}`}>
          {meta.supportEmail || 'support@tylo.systems'}
        </a>
        . Commercial questions may use{' '}
        <a href="mailto:growth@tylocare.com">growth@tylocare.com</a>.
      </p>

      <h2>Submit a support request</h2>
      {needsAuth && !user ? (
        <p className="legal-page__auth-banner" role="status">
          This category is account-specific. Please{' '}
          <Link to="/login">sign in</Link> first, then return to Support to continue.
        </p>
      ) : null}
      {user ? (
        <p className="legal-page__hint">
          Signed in as {user.email}. Account-specific categories are available.
        </p>
      ) : null}

      <FormShell
        variant="page"
        asForm
        formProps={{
          onSubmit: onSubmit,
          'aria-label': 'Support request form',
        }}
        footer={(
          <>
            <Button type="submit" disabled={busy || (needsAuth && !user)}>
              {busy ? 'Submitting…' : 'Submit request'}
            </Button>
            <Link to="/privacy" className="btn secondary">Privacy</Link>
          </>
        )}
      >
        <FormGrid className="legal-page__grid">
          <Input
            label="Full name"
            required
            value={form.requesterName}
            onChange={(e) => updateField('requesterName', e.target.value)}
          />
          <Input
            label="Email"
            type="email"
            required
            value={form.requesterEmail}
            onChange={(e) => updateField('requesterEmail', e.target.value)}
          />
          <Input
            label="Phone (optional)"
            value={form.requesterPhone}
            onChange={(e) => updateField('requesterPhone', e.target.value)}
          />
          <div className="field">
            <label htmlFor="support-category">
              Category
              <span className="field-required" aria-hidden="true"> *</span>
            </label>
            <select
              id="support-category"
              className="field-input"
              value={form.category}
              onChange={(e) => updateField('category', e.target.value)}
              required
            >
              {(meta.categories || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}{c.accountSpecific ? ' (sign-in required)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="support-module">
              Module
              <span className="field-required" aria-hidden="true"> *</span>
            </label>
            <select
              id="support-module"
              className="field-input"
              value={form.module}
              onChange={(e) => updateField('module', e.target.value)}
              required
            >
              {(meta.modules || []).map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </div>
          <Input
            label="Subject"
            containerClassName="legal-page__full tylo-form-span-full"
            required
            value={form.subject}
            onChange={(e) => updateField('subject', e.target.value)}
            maxLength={160}
          />
          <div className="field legal-page__full tylo-form-span-full">
            <label htmlFor="support-description">
              Description
              <span className="field-required" aria-hidden="true"> *</span>
            </label>
            <textarea
              id="support-description"
              className="field-input"
              rows={5}
              required
              minLength={20}
              maxLength={5000}
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="Describe the issue, environment (QA/Production), and any reference IDs."
            />
          </div>
          <div className="field legal-page__full tylo-form-span-full">
            <label htmlFor="support-attachment">Attachment (optional)</label>
            <FilePicker
              id="support-attachment"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,application/pdf,image/png,image/jpeg,image/webp,text/plain"
              emptyLabel="PDF, image, or text — max 5 MB"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </div>
          {error ? <p className="error-text legal-page__full tylo-form-span-full" role="alert">{error}</p> : null}
        </FormGrid>
      </FormShell>

      {result ? (
        <div className="legal-page__ticket" role="status">
          <p>
            Request received. Ticket reference:{' '}
            <strong>{result.ticketRef}</strong>
          </p>
          <p className="legal-page__hint">{result.message}</p>
          <p className="legal-page__hint">Status: {result.status}</p>
        </div>
      ) : null}

      <h2>Check ticket status</h2>
      <p className="legal-page__hint">
        Enter the ticket reference from your acknowledgement email. Providing the same email used
        on the request improves matching.
      </p>
      <form className="legal-page__status" onSubmit={onLookup} aria-label="Ticket status lookup">
        <Input
          label="Ticket reference"
          value={lookupRef}
          onChange={(e) => setLookupRef(e.target.value)}
          placeholder="SUP-YYYYMMDD-XXXXXX"
          required
        />
        <Input
          label="Email (optional)"
          type="email"
          value={lookupEmail}
          onChange={(e) => setLookupEmail(e.target.value)}
        />
        <Button type="submit" variant="secondary" disabled={lookupBusy}>
          {lookupBusy ? 'Checking…' : 'Check status'}
        </Button>
      </form>
      {lookupError ? <p className="error-text" role="alert">{lookupError}</p> : null}
      {lookupResult ? (
        <div className="legal-page__ticket" role="status">
          <p>
            <strong>{lookupResult.ticketRef}</strong> — {lookupResult.status}
          </p>
          <p className="legal-page__hint">
            {lookupResult.subject}
            {lookupResult.createdAt ? ` · submitted ${formatDateTime(lookupResult.createdAt)}` : ''}
          </p>
        </div>
      ) : null}

      <p className="legal-page__note">
        Response targets in the user manual are business-hours acknowledgement goals for Production
        issues emailed to support. In-app tickets reuse the Email Centre queue when SMTP is configured.
      </p>
    </LegalPageShell>
  );
}
