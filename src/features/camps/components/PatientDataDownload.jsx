/** Admin and Super Admin: one programme's tested patients as Excel, between two camp dates. */
import { useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import DateInput from '../../../components/ui/DateInput.jsx';
import { clientMasterApi } from '../campOpsApi.js';

export function PatientDataDownload({ recordId, programName = '' }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const ready = Boolean(from && to && from <= to);

  async function download() {
    setError('');
    try {
      const name = programName.replace(/[^\w.-]+/g, '_') || 'Programme';
      await clientMasterApi.downloadPatients(recordId, { dateFrom: from, dateTo: to }, `Patients_${name}_${from}_to_${to}.xlsx`);
    } catch (err) {
      setError(err.message || 'Could not download the patient list');
    }
  }

  return (
    <div className="client-master-patient-download" role="group" aria-label="Download patient list">
      <DateInput label="Camps from" value={from} max={to || undefined} onChange={setFrom} />
      <DateInput label="Camps to" value={to} min={from || undefined} onChange={setTo} />
      <Button variant="secondary" disabled={!ready} loadingText="Preparing…" onClick={download}>Download patient list</Button>
      <small>One row per tested patient, with this programme’s own test columns. Every download is recorded.</small>
      {error ? <p className="meta-text" role="alert">{error}</p> : null}
    </div>
  );
}
