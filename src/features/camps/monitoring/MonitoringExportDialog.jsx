import { useState } from 'react';
import Button from '../../../components/ui/Button.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import ModalShell from '../../../components/ui/ModalShell.jsx';
import { StdDateInput } from '../../../components/ui/StdDateTimeInputs.jsx';
import { monitoringApi } from '../campOpsApi.js';
import { formatDate } from '../utils/dateFormat.js';

/** The server exports up to a year at a time. */
const MAX_EXPORT_DAYS = 366;

function rangeProblem(from, to) {
  if (!from || !to) return 'Pick both dates.';
  if (to < from) return 'The To date must be on or after the From date.';
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  return days > MAX_EXPORT_DAYS ? 'Pick a date range of up to one year.' : '';
}

/**
 * Download camp-wise monitoring as Excel for a date range of its own.
 *
 * @param {object} filters API parameters of the filters on the page, dates included
 * @param {string[]} filterLabels the same filters in words, without the dates
 */
export default function MonitoringExportDialog({ filters, filterLabels, onClose }) {
  const [from, setFrom] = useState(filters.dateFrom);
  const [to, setTo] = useState(filters.dateTo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    const problem = rangeProblem(from, to);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await monitoringApi.exportExcel(
        { ...filters, dateFrom: from, dateTo: to },
        `Sab Theek ${formatDate(from)} to ${formatDate(to)}.xlsx`,
      );
      onClose();
    } catch (err) {
      setError(err?.message || 'The file could not be downloaded. Please try again.');
      setBusy(false);
    }
  }

  return (
    <ModalShell title="Export to Excel" onClose={onClose}>
      <form className="cm-export" onSubmit={handleSubmit} noValidate>
        <div className="cm-export__dates">
          <label className="cm-export__field">
            From
            <StdDateInput value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Export from date" />
          </label>
          <label className="cm-export__field">
            To
            <StdDateInput value={to} onChange={(e) => setTo(e.target.value)} aria-label="Export to date" />
          </label>
        </div>
        <p className="cm-export__note">
          {filterLabels.length
            ? `Only camps matching your filters: ${filterLabels.join(', ')}. Reset the filters to export every camp.`
            : 'Every assigned camp in these dates, except cancelled ones.'}
        </p>
        {error ? <FeedbackBanner variant="error">{error}</FeedbackBanner> : null}
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" loading={busy} loadingText="Preparing…">Download Excel</Button>
        </div>
      </form>
    </ModalShell>
  );
}
