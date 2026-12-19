import { lazy, Suspense, useEffect, useRef } from 'react';
import { istTodayIso } from '../../shared/istTime.js';
import { clearBreaksStatus, loadBreaksStatus, shiftDone, useBreaksStatus } from './breaksStatus.js';

const ShiftGreeting = lazy(() => import('./ShiftGreeting.jsx'));
/** Let the page itself load first. */
const START_DELAY_MS = 1200;

/**
 * Asks once when TYLO ONE opens whether to greet this person, and again only when they come back
 * on a new day. While Break Monitoring is off this is the only thing that runs.
 */
export default function BreaksHost({ user }) {
  const { shifts, suggested } = useBreaksStatus();
  const checkedOn = useRef('');
  const userId = user?.id || user?._id;

  useEffect(() => {
    if (!userId) return undefined;
    const check = () => {
      const today = istTodayIso();
      if (document.hidden || checkedOn.current === today) return;
      checkedOn.current = today;
      loadBreaksStatus().catch(() => {
        // Never get in the way of TYLO ONE; the next visit asks again.
        checkedOn.current = '';
      });
    };
    const timer = window.setTimeout(check, START_DELAY_MS);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      checkedOn.current = '';
      clearBreaksStatus();
    };
  }, [userId]);

  if (!shifts.length) return null;
  return (
    <Suspense fallback={null}>
      <ShiftGreeting name={user.fullName} shifts={shifts} suggested={suggested} onDone={shiftDone} />
    </Suspense>
  );
}
