import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BadgeCheck,
  CircleAlert,
  Hash,
  Info,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import EngineeredBy from '../../components/EngineeredBy.jsx';
import {
  BRAND_LOGO_ALT,
  BRAND_LOGO_HD_SRC,
  TYLO_WEBSITE_URL,
} from '../../shared/brandAssets.js';
import { proofApi } from './proofApi.js';
import './proof.css';

const EMPTY = { certificateId: '', recipientName: '' };
const VERIFY_TYPES = Object.freeze({
  CERTIFICATE: 'certificate',
});

export default function ProofPage() {
  const [searchParams] = useSearchParams();
  const [verifyType, setVerifyType] = useState(VERIFY_TYPES.CERTIFICATE);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    const id = String(searchParams.get('id') || '').trim();
    if (!id) return;
    setForm((prev) => (prev.certificateId ? prev : { ...prev, certificateId: id }));
  }, [searchParams]);

  function setField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function clearResult() {
    setResult(null);
    setError('');
  }

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setResult(null);
    if (verifyType !== VERIFY_TYPES.CERTIFICATE) {
      setError('Only certificate verification is available right now.');
      return;
    }
    const certificateId = form.certificateId.trim();
    const recipientName = form.recipientName.trim();
    if (!certificateId || !recipientName) {
      setError('Enter both Certificate ID and Recipient Name.');
      return;
    }
    setBusy(true);
    try {
      const data = await proofApi.verify({ certificateId, recipientName });
      setResult(data);
    } catch (err) {
      setError(err?.message || 'Verification failed. Try again later.');
    } finally {
      setBusy(false);
    }
  }

  const verified = result?.outcome === 'verified';
  const unable = result?.outcome === 'unable_to_verify';
  const showingResult = verified || unable;

  return (
    <div className="proof-portal">
      <div className="proof-portal__glow proof-portal__glow--a" aria-hidden="true" />
      <div className="proof-portal__glow proof-portal__glow--b" aria-hidden="true" />

      <div className="proof-portal__shell">
        <header className="proof-portal__top">
          <Link to="/login" className="proof-portal__brand" aria-label="TYLO Care home">
            <img
              className="proof-portal__logo"
              src={BRAND_LOGO_HD_SRC}
              alt={BRAND_LOGO_ALT}
              width={208}
              height={78}
              decoding="async"
              fetchPriority="high"
              draggable={false}
            />
          </Link>

          <div className="proof-portal__product" aria-label="Verify Authenticity">
            <span className="proof-portal__product-mark" aria-hidden="true">
              <ShieldCheck size={16} strokeWidth={1.85} />
            </span>
            <span className="proof-portal__product-name">Verify Authenticity</span>
          </div>

          <div className="proof-portal__top-actions">
            <span className="proof-portal__public-badge">
              <Lock size={13} strokeWidth={1.85} aria-hidden="true" />
              Public Verification
            </span>
            <Link to="/login" className="proof-portal__signin">
              Sign in
            </Link>
          </div>
        </header>

        <main className="proof-portal__main">
          <section className="proof-card" aria-label="Verification">
            <div className="proof-card__visual" aria-hidden="true">
              <div className="proof-card__glass">
                <ShieldCheck size={42} strokeWidth={1.5} className="proof-card__glass-icon" />
              </div>
            </div>

            <div className="proof-card__panel">
              <div className="proof-card__body">
                {showingResult ? (
                  verified ? (
                    <section className="proof-result proof-result--verified" aria-live="polite">
                      <div className="proof-result__header">
                        <span className="proof-result__icon" aria-hidden="true">
                          <BadgeCheck size={18} strokeWidth={1.75} />
                        </span>
                        <div>
                          <p className="proof-result__status">Verified</p>
                          <p className="proof-result__sub">This certificate matches TYLO records.</p>
                        </div>
                      </div>
                      <dl className="proof-result__facts">
                        <div>
                          <dt>Certificate ID</dt>
                          <dd>{result.certificateId}</dd>
                        </div>
                        <div>
                          <dt>Recipient</dt>
                          <dd>{result.recipientName}</dd>
                        </div>
                        {result.program ? (
                          <div>
                            <dt>Program</dt>
                            <dd>{result.program}</dd>
                          </div>
                        ) : null}
                        {result.issuedAt ? (
                          <div>
                            <dt>Issue date</dt>
                            <dd>{result.issuedAt}</dd>
                          </div>
                        ) : null}
                        <div>
                          <dt>Document type</dt>
                          <dd>{result.documentType}</dd>
                        </div>
                      </dl>
                      <div className="proof-result__actions">
                        <Button type="button" variant="secondary" onClick={clearResult}>
                          Verify another
                        </Button>
                      </div>
                    </section>
                  ) : (
                    <section className="proof-result proof-result--unable" aria-live="polite">
                      <div className="proof-result__header">
                        <span className="proof-result__icon" aria-hidden="true">
                          <CircleAlert size={18} strokeWidth={1.75} />
                        </span>
                        <div>
                          <p className="proof-result__status">Unable to Verify</p>
                          <p className="proof-result__message">
                            We could not confirm this certificate with the details provided.
                            Check the Certificate ID and recipient name, then try again.
                          </p>
                        </div>
                      </div>
                      <div className="proof-result__actions">
                        <Button type="button" variant="secondary" onClick={clearResult}>
                          Try again
                        </Button>
                      </div>
                    </section>
                  )
                ) : (
                  <form
                    className="proof-card__form"
                    onSubmit={onSubmit}
                    aria-label="Verify certificate"
                  >
                    <div className="field proof-card__type">
                      <label htmlFor="proof-verify-type">
                        What would you like to verify?
                        <span className="field-required" aria-hidden="true"> *</span>
                      </label>
                      <AdaptiveSelect
                        id="proof-verify-type"
                        name="verifyType"
                        value={verifyType}
                        onChange={(e) => setVerifyType(e.target.value)}
                        aria-label="What would you like to verify?"
                        required
                        className="proof-card__type-select"
                      >
                        <option value="certificate">Certificate</option>
                        <option value="document" disabled>
                          Document (coming soon)
                        </option>
                        <option value="ownership" disabled>
                          Ownership (coming soon)
                        </option>
                      </AdaptiveSelect>
                    </div>

                    <div className="proof-card__fields">
                      <Input
                        label="Certificate ID"
                        name="certificateId"
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="e.g. TC-TRAIN-2026-00487"
                        value={form.certificateId}
                        onChange={(e) => setField('certificateId', e.target.value)}
                        leftIcon={<Hash size={15} strokeWidth={1.85} />}
                        required
                      />
                      <Input
                        label="Recipient Name"
                        name="recipientName"
                        autoComplete="name"
                        placeholder="Full name as on the certificate"
                        value={form.recipientName}
                        onChange={(e) => setField('recipientName', e.target.value)}
                        leftIcon={<User size={15} strokeWidth={1.85} />}
                        required
                      />
                    </div>

                    {error ? (
                      <p className="proof-card__error" role="alert">{error}</p>
                    ) : null}

                    <Button
                      type="submit"
                      variant="primary"
                      className="proof-card__submit"
                      disabled={busy}
                      loading={busy}
                      icon={<ShieldCheck size={16} strokeWidth={1.85} aria-hidden="true" />}
                    >
                      {busy ? 'Verifying…' : 'Verify Record'}
                    </Button>
                  </form>
                )}
              </div>

              <p className="proof-card__tip">
                <Info size={14} strokeWidth={1.85} aria-hidden="true" />
                Enter details exactly as issued. The name must match the record.
              </p>
            </div>
          </section>
        </main>

        <footer className="proof-portal__footer">
          <div className="proof-portal__legal" aria-label="Brand footer">
            <span className="proof-portal__legal-copy">
              © 2026{' '}
              <a
                className="proof-portal__legal-brand"
                href={TYLO_WEBSITE_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Tylo Care Pvt. Ltd.
              </a>
            </span>
            <span className="proof-portal__legal-sep" aria-hidden="true">
              ·
            </span>
            <Link to="/privacy">Privacy</Link>
            <span className="proof-portal__legal-sep" aria-hidden="true">
              ·
            </span>
            <Link to="/support">Support</Link>
            <span className="proof-portal__legal-sep" aria-hidden="true">
              ·
            </span>
            <EngineeredBy as="span" className="proof-portal__engineered" />
          </div>
        </footer>
      </div>
    </div>
  );
}
