import { useEffect, useState } from 'react';
import AdaptiveSelect from '../../../components/ui/AdaptiveSelect.jsx';
import Button from '../../../components/ui/Button.jsx';
import DataTable from '../../../components/ui/DataTable.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import ModalShell from '../../../components/ui/ModalShell.jsx';
import { api } from '../../../shared/api.js';
import { previewEmailHtml } from './tabs.js';
import CloseButton from '../../../components/ui/CloseButton.jsx';

const camps = (count) => `${count} ${count === 1 ? 'camp' : 'camps'}`;

function EmailPreview({ email, periodLabel, bcc }) {
  const { file } = email;
  return (
    <>
      {email.skipped ? (
        <FeedbackBanner variant="info">There are no camps for {periodLabel}, so this email would be skipped.</FeedbackBanner>
      ) : null}
      <dl className="ecx-facts">
        <div><dt>To</dt><dd>{email.to.join(', ') || 'None'}</dd></div>
        <div><dt>CC</dt><dd>{email.cc.join(', ') || 'None'}</dd></div>
        <div><dt>BCC (hidden)</dt><dd>{bcc}</dd></div>
        <div><dt>Subject</dt><dd>{email.subject}</dd></div>
        <div><dt>Camps of</dt><dd>{email.programmes}</dd></div>
      </dl>
      <iframe className="ecx-email-frame ecx-mis-frame" title="MIS email" sandbox="" srcDoc={previewEmailHtml(email.html)} />
      {file ? (
        <section className="ecx-form" aria-label="Excel file">
          <p className="ecx-mis-file">
            <strong>{file.name}</strong>{' '}
            <span className="muted">
              {email.campCount > file.sampleRows.length
                ? `First ${file.sampleRows.length} of ${camps(email.campCount)}`
                : camps(email.campCount)}
            </span>
          </p>
          <DataTable
            label="Excel rows"
            columns={file.headers.map((header, i) => ({ key: header, label: header, nowrap: true, render: (row) => row[i] }))}
            rows={file.sampleRows}
            rowKey={(row, i) => String(i)}
            autoWidth
            cards={false}
            minWidth={file.headers.length * 110}
            empty={{ title: 'No camps in this period' }}
          />
        </section>
      ) : null}
    </>
  );
}

/** The MIS as it would look if it went out today, one email at a time. Opens for `draft`, saved or not; sends nothing. */
export default function ClientMisPreview({ draft, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (!draft) return undefined;
    let live = true;
    setData(null);
    setError('');
    setShown(0);
    api('/client-mis/preview', { method: 'POST', body: draft })
      .then((res) => live && setData(res.data))
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [draft]);

  if (!draft) return null;
  const email = data?.emails[shown];
  const nobody = data && !data.emails[0].to.length;
  return (
    <ModalShell open onClose={onClose} titleId="ecx-mis-preview" panelClassName="modal-card ecx-detail">
      <header className="ecx-detail__head">
        <h2 id="ecx-mis-preview">If it went out today</h2>
        <CloseButton onClick={onClose} />
      </header>
      {error ? <FeedbackBanner variant="error">{error}</FeedbackBanner> : null}
      {!data && !error ? <p className="muted" role="status">Preparing the preview…</p> : null}
      {nobody ? (
        <FeedbackBanner variant="warning">Nobody would receive this. Add a SPOC email in Client Master, or an address for all camps.</FeedbackBanner>
      ) : null}
      {data && !nobody && data.unsentCamps ? (
        <FeedbackBanner variant="warning">
          {camps(data.unsentCamps)} of {data.campCount} would reach nobody
          {data.withoutSpoc.length ? `. No SPOC email: ${data.withoutSpoc.join(', ')}.` : ': no active programme matches their division and method.'}
        </FeedbackBanner>
      ) : null}
      {data?.emails.length > 1 ? (
        <label className="field">
          <span>{data.emails.length} separate emails. Show</span>
          <AdaptiveSelect aria-label="Email to show" value={String(shown)} onChange={(e) => setShown(Number(e.target.value) || 0)}>
            {data.emails.map((item, i) => (
              <option key={`${item.isFull}${item.programmes}`} value={i}>
                {item.isFull ? 'All camps' : item.programmes}: {item.to.join(', ')} ({camps(item.campCount)})
              </option>
            ))}
          </AdaptiveSelect>
        </label>
      ) : null}
      {email ? <EmailPreview email={email} periodLabel={data.periodLabel} bcc={data.bcc} /> : null}
      <footer className="ecx-detail__foot">
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </footer>
    </ModalShell>
  );
}
