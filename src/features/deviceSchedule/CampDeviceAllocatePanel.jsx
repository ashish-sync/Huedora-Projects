import { useState } from 'react';
import { api } from '../../shared/api.js';
import { useAuth } from '../../shared/auth.jsx';
import Button from '../../components/ui/Button.jsx';

/**
 * Minimal Tylo-side allocate action for camps that need devices.
 * Engine picks serials from the camp HQ pool — no serial picker in admin UI.
 */
export default function CampDeviceAllocatePanel({ camp, onUpdated }) {
  const auth = useAuth();
  const can = typeof auth?.can === 'function' ? auth.can : () => false;
  const canBook = can('device-schedule:book') || can('device-schedule:manage') || can('*');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  if (!camp?._id || !canBook) return null;

  const status = camp.deviceAllocationStatus || 'not_required';
  if (status === 'not_required') return null;

  const hasHq = Boolean(camp.hqId);
  const needsAction = status === 'pending' || status === 'partial' || status === 'blocked_config';

  const allocate = async () => {
    setBusy(true);
    setError('');
    setMsg('');
    if (!camp.hqId) {
      setError('Set camp HQ before allocating.');
      setBusy(false);
      return;
    }
    try {
      await api(`/device-schedule/camps/${camp._id}/allocate`, {
        method: 'POST',
        body: {
          clientRequestId: `camp-allocate:${camp._id}:${Date.now()}`,
          confirm: true,
        },
      });
      setMsg('Devices allocated.');
      onUpdated?.();
    } catch (err) {
      setError(err.message || 'Allocation failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel stack-gap" style={{ marginTop: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
        <div>
          <strong>Device allocation</strong>
          <p className="meta-text" style={{ margin: '4px 0 0' }}>
            Status: {status.replace(/_/g, ' ')}
            {status === 'blocked_config'
              ? ' — configure programme device requirements in Client Master first.'
              : !hasHq
                ? ' — set camp HQ before allocating.'
                : null}
          </p>
        </div>
        {needsAction && status !== 'blocked_config' && hasHq ? (
          <Button type="button" variant="primary" loading={busy} onClick={allocate}>
            Allocate devices
          </Button>
        ) : null}
      </div>
      {needsAction && status !== 'blocked_config' && !hasHq ? (
        <p className="form-error">Set camp HQ before allocating.</p>
      ) : null}
      {error ? <p className="form-error">{error}</p> : null}
      {msg ? <p className="ok-text">{msg}</p> : null}
    </div>
  );
}
