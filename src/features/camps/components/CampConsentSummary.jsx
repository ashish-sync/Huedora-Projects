/** Consent and patient entries captured on the HCW link. Hidden when the camp has none. */
import { useEffect, useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import DataTable, { CellText } from '../../../components/ui/DataTable.jsx';
import { apiUrl } from '../../../shared/config.js';
import { campApi } from '../campOpsApi.js';

const ROLE_LABELS = { doctor: 'Doctor', fmr: 'Others' };

function consentText(consent) {
  if (!consent) return 'Not recorded yet';
  const how = {
    verified: 'agreed by code',
    paper: `signed paper form (${consent.paperReason})`,
    declined: 'did not agree',
    sent: 'link sent, waiting for the code',
    on_record: `yearly consent used, given on ${consent.agreedOn}${consent.fromCampId ? ` at camp ${consent.fromCampId}` : ''}, valid till ${consent.validTill}`,
  }[consent.status] || consent.status;
  return consent.name ? `${ROLE_LABELS[consent.role]} ${consent.name}: ${how}` : how;
}

function testText(tests) {
  return tests.length
    ? tests.map((row) => `${row.label}: ${Array.isArray(row.value) ? row.value.join(', ') : String(row.value)}`).join('; ')
    : '—';
}

const PATIENT_COLUMNS = [
  { key: 'serial', label: 'No.', width: '8%', render: (row) => <CellText strong>{String(row.serial)}</CellText> },
  { key: 'who', label: 'Patient', width: '18%', render: (row) => <CellText>{`${row.age} yrs, ${row.gender}`}</CellText> },
  {
    key: 'mobile', label: 'Mobile', width: '20%',
    render: (row) => <CellText sub={row.consent?.familyPhone ? 'Parent or guardian' : ''}>{row.consent?.mobileMasked}</CellText>,
  },
  { key: 'consent', label: 'Consent', width: '22%', render: (row) => <CellText>{consentText(row.consent)}</CellText> },
  { key: 'tests', label: 'Test values', width: '20%', render: (row) => <CellText>{testText(row.tests)}</CellText> },
  {
    key: 'report', label: 'Report', width: '12%',
    render: (row) => (row.report?.url
      ? <a href={apiUrl(row.report.url)} target="_blank" rel="noopener noreferrer" aria-label={`View patient ${row.serial} test report`}>View</a>
      : <CellText>—</CellText>),
  },
];

export function CampConsentSummary({ campId, isAdmin = false }) {
  const [summary, setSummary] = useState(null);
  const [patients, setPatients] = useState(null);
  const [error, setError] = useState('');
  const [stopping, setStopping] = useState(''); // '' | 'ask' | 'busy'

  useEffect(() => {
    if (!campId) return undefined;
    let active = true;
    setSummary(null);
    setPatients(null);
    setError('');
    campApi.consentSummary(campId)
      .then((res) => { if (active) setSummary(res?.data?.data || res?.data || null); })
      .catch(() => { if (active) setError('Could not load consent details'); });
    return () => { active = false; };
  }, [campId]);

  async function showPatients() {
    setError('');
    try {
      const res = await campApi.campPatients(campId);
      setPatients(res?.data?.data || res?.data || []);
    } catch (err) {
      setError(err.message || 'Could not load patients');
    }
  }

  async function downloadPatients() {
    setError('');
    try {
      await campApi.downloadCampPatients(campId, summary.campId);
    } catch (err) {
      setError(err.message || 'Could not download the patient list');
    }
  }

  async function stopYearly() {
    setStopping('busy');
    setError('');
    try {
      const res = await campApi.stopYearlyConsent(campId);
      setSummary(res?.data?.data || res?.data);
    } catch (err) {
      setError(err.message || 'Could not stop the yearly consent');
    } finally {
      setStopping('');
    }
  }

  if (error && !summary) return <p className="meta-text" role="alert">{error}</p>;
  if (!summary || (!summary.enabled && !summary.campConsent)) return null;
  const counts = summary.patients;
  return (
    <section className="camp-lifecycle-docs" aria-label="Consent and patients">
      <h4>Consent and patients</h4>
      <p className="meta-text">Camp consent: {consentText(summary.campConsent)}</p>
      {summary.campConsent?.status === 'on_record' && summary.campConsent.delivery === 'failed' ? (
        <p className="meta-text" role="note">Check: the doctor was not told about this camp, as the WhatsApp message was not sent.</p>
      ) : null}
      <p className="meta-text">
        Patients: {counts.complete} of {counts.total} complete. {counts.byCode} by code, {counts.byPaper} on paper
        {counts.declined ? `, ${counts.declined} did not agree` : ''}.
      </p>
      {counts.mostOnOnePhone > 2 ? (
        <p className="meta-text" role="note">Check: one mobile number was used for {counts.mostOnOnePhone} patients.</p>
      ) : null}
      {error ? <p className="meta-text" role="alert">{error}</p> : null}
      {isAdmin && (counts.total || summary.campConsent?.yearly) ? (
        <div className="form-actions">
          {summary.campConsent?.yearly ? <Button variant="secondary" size="compact" onClick={() => setStopping('ask')}>Stop yearly consent</Button> : null}
          {counts.total && !patients ? <Button variant="secondary" size="compact" onClick={showPatients}>Show patient details</Button> : null}
          {counts.total ? <Button variant="secondary" size="compact" onClick={downloadPatients}>Download patient list</Button> : null}
        </div>
      ) : null}
      <ConfirmDialog
        open={Boolean(stopping)}
        title="Stop yearly consent?"
        message={`${summary.campConsent?.name || 'The doctor'} will be asked for consent again at this client’s next camp. Camps already recorded do not change.`}
        confirmLabel="Stop yearly consent"
        loading={stopping === 'busy'}
        onConfirm={stopYearly}
        onCancel={() => setStopping('')}
      />
      {patients ? (
        <DataTable label="Patients" columns={PATIENT_COLUMNS} rows={patients} rowKey={(row) => row.id} />
      ) : null}
    </section>
  );
}
