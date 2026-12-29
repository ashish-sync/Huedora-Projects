import { useEffect, useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import { api } from '../../shared/api.js';
import { formatTime } from '../../shared/dateFormat.js';

/** After sending an email by hand: when it leaves, with a Cancel button until then. `email` is what the server returned. */
export default function HeldEmailNotice({ email }) {
  const [state, setState] = useState('waiting');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { deliveryId: id, heldUntil, to } = email || {};

  useEffect(() => {
    setState('waiting');
    setError('');
    if (!heldUntil) return undefined;
    const timer = setTimeout(() => setState((now) => (now === 'waiting' ? 'left' : now)), Math.max(0, Date.parse(heldUntil) - Date.now()));
    return () => clearTimeout(timer);
  }, [id, heldUntil]);

  if (!heldUntil) return null;

  const cancel = async () => {
    setBusy(true);
    setError('');
    try {
      await api(`/email-center/deliveries/${id}/cancel`, { method: 'POST', body: { undo: true } });
      setState('cancelled');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (error) return <FeedbackBanner>{error}</FeedbackBanner>;
  if (state === 'cancelled') return <FeedbackBanner variant="success">Email to {to} cancelled. It was not sent.</FeedbackBanner>;
  if (state === 'left') return <FeedbackBanner variant="success">Email to {to} is on its way.</FeedbackBanner>;
  return (
    <FeedbackBanner variant="info" className="held-email">
      <span>Email to {to} leaves at {formatTime(heldUntil)}.</span>
      <Button variant="secondary" size="sm" loading={busy} onClick={cancel}>Cancel email</Button>
    </FeedbackBanner>
  );
}
