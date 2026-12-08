import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import FormShell from '../../components/ui/FormShell.jsx';
import { FormGrid } from '../../components/ui/FormLayout.jsx';
import LegalPageShell from '../legal/LegalPageShell.jsx';
import { proofApi } from './proofApi.js';
import './proof.css';

const EMPTY = { certificateId: '', recipientName: '' };

export default function ProofPage() {
  const [searchParams] = useSearchParams();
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

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    setResult(null);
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

  return (
    <LegalPageShell title="TYLO PROOF" active="proof">
      <div className="proof-page">
        <p className="proof-page__eyebrow">TYLO PROOF</p>
        <h1 className="proof-page__title">Certificate verification</h1>
        <p className="proof-page__lead">
          Confirm a TYLO Training Certificate with the Certificate ID and the recipient&apos;s name.
          No login required.
        </p>

        <FormShell
          variant="page"
          asForm
          className="proof-page__form"
          formProps={{
            onSubmit,
            'aria-label': 'Verify certificate',
          }}
          footer={(
            <Button type="submit" variant="primary" disabled={busy} loading={busy}>
              {busy ? 'Verifying…' : 'Verify certificate'}
            </Button>
          )}
        >
          <FormGrid>
            <Input
              label="Certificate ID"
              name="certificateId"
              autoComplete="off"
              spellCheck={false}
              placeholder="TC-TRAIN-2026-00487"
              value={form.certificateId}
              onChange={(e) => setField('certificateId', e.target.value)}
              required
            />
            <Input
              label="Recipient Name"
              name="recipientName"
              autoComplete="name"
              placeholder="Full name as on the certificate"
              value={form.recipientName}
              onChange={(e) => setField('recipientName', e.target.value)}
              required
            />
          </FormGrid>

          {error ? (
            <p className="proof-page__error" role="alert">{error}</p>
          ) : null}
        </FormShell>

        {verified ? (
          <section className="proof-result proof-result--verified" aria-live="polite">
            <p className="proof-result__status">Verified</p>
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
          </section>
        ) : null}

        {unable ? (
          <section className="proof-result proof-result--unable" aria-live="polite">
            <p className="proof-result__status">Unable to Verify</p>
            <p className="proof-result__message">
              We could not confirm this certificate with the details provided.
              Check the Certificate ID and recipient name, then try again.
            </p>
          </section>
        ) : null}
      </div>
    </LegalPageShell>
  );
}
