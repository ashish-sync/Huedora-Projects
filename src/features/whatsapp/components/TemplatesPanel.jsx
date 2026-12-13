import Button from '../../../components/ui/Button.jsx';
import { formatTime } from '../whatsappUtils.js';

export default function TemplatesPanel({ templates = [], canManage, syncing, onSync }) {
  return (
    <section className="wa-panel" aria-label="Templates">
      <div className="wa-panel__head">
        <p className="wa-muted">
          Templates are created and approved in Meta Business Manager. Sync to pull the latest status.
          Only approved templates with text headers and numbered values can be sent today.
        </p>
        {canManage && <Button onClick={onSync} loading={syncing} loadingText="Syncing…">Sync from Meta</Button>}
      </div>
      {templates.length === 0 ? (
        <p className="wa-muted">No templates yet.{canManage ? ' Use “Sync from Meta”.' : ''}</p>
      ) : (
        <div className="table-wrap">
          <table className="wa-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Language</th>
                <th>Category</th>
                <th>Status</th>
                <th>Values</th>
                <th>Body</th>
                <th>Synced</th>
              </tr>
            </thead>
            <tbody>
              {templates.map((t) => (
                <tr key={t.id}>
                  <td><strong>{t.name}</strong></td>
                  <td>{t.language}</td>
                  <td>{t.category?.toLowerCase()}</td>
                  <td>
                    <span className={`wa-pill ${t.usable ? 'wa-pill--ok' : t.status === 'REJECTED' ? 'wa-pill--error' : ''}`}>
                      {t.remoteMissing ? 'Deleted at Meta' : t.status?.toLowerCase()}
                    </span>
                    {t.status === 'APPROVED' && !t.analysis?.supportedInPhase1 && (
                      <small className="wa-muted"> · not supported yet</small>
                    )}
                    {t.rejectedReason && <small className="wa-muted"> · {t.rejectedReason}</small>}
                  </td>
                  <td>{(t.analysis?.bodyParamCount || 0) + (t.analysis?.headerParamCount || 0)}</td>
                  <td className="wa-table__body">{t.analysis?.bodyText}</td>
                  <td>{formatTime(t.syncedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
