import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import PageShell, { EmptyState } from '../../components/ui/PageShell.jsx';
import { api } from '../../shared/api.js';
import { MODULE } from '../../shared/labels.js';
import BreakBoard from './BreakBoard.jsx';
import BreakDevices from './BreakDevices.jsx';
import './breaks.css';

/** Break Monitoring for admins: today's board and the approved PCs. Opens only on the office network. */
export default function BreakMonitorPage() {
  const [office, setOffice] = useState(null);
  const [view, setView] = useState('board');
  const [error, setError] = useState('');

  const load = useCallback(() => api('/breaks/office').then(({ data }) => setOffice(data), (err) => setError(err.message)), []);
  useEffect(() => { load(); }, [load]);

  async function saveThisAddress() {
    setError('');
    try {
      await api('/breaks/office', { method: 'PUT', body: { ip: office.ip } });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  const isBoard = view === 'board';
  const isOff = !office && /switched off/i.test(error);
  return (
    <PageShell
      breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: 'Break Monitoring' }]}
      title="Break Monitoring"
      description={isBoard ? 'Who is on break, and who needs attention.' : 'PCs that count breaks, one per employee.'}
      actions={office?.atOffice ? (
        <Button variant="secondary" onClick={() => setView(isBoard ? 'devices' : 'board')}>{isBoard ? 'Manage PCs' : 'Back to breaks'}</Button>
      ) : null}
    >
      {isOff ? (
        <EmptyState
          title="Break Monitoring is switched off"
          description="Breaks are not being counted. It is switched on in the server settings, so ask whoever runs TYLO One for you."
        />
      ) : (
        <FeedbackAlerts error={error} />
      )}
      {office && !office.atOffice ? (
        <section className="card break-office">
          <h3>This page opens only on the office network</h3>
          <p>
            Your internet address is <strong>{office.ip}</strong>. The office address is{' '}
            <strong>{office.officeIps.join(', ') || 'not set yet'}</strong>.
          </p>
          {office.canChange ? (
            <>
              <p className="muted">If you are at the office now, save this address as the office address.</p>
              <Button onClick={saveThisAddress}>I am at the office. Save this address</Button>
            </>
          ) : <p className="muted">A Super Admin can set the office address.</p>}
        </section>
      ) : null}
      {office?.atOffice ? (isBoard ? <BreakBoard /> : <BreakDevices />) : null}
    </PageShell>
  );
}
