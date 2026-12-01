import { Link } from 'react-router-dom';
import { CampRecoveryPanel } from './components/CampRecoveryPanel.jsx';
import { useCampOpsAuth } from './useCampOpsAuth.js';
import { CAMP_PATH } from '../../shared/moduleRoutes.js';
import { NAV } from '../../shared/labels.js';

/**
 * Dedicated Camp One Deleted Camps screen (admin-only).
 * Surfaced as a top-level Create / Manage / Deleted Camps switcher tab.
 */
export default function CampRecoveryPage() {
  const { isPaymentConfirmedAdmin, isStrictAdmin } = useCampOpsAuth();
  const canManageRecovery = Boolean(isPaymentConfirmedAdmin?.() || isStrictAdmin?.());

  if (!canManageRecovery) {
    return (
      <div className="card">
        <p className="muted">You do not have access to {NAV.CAMP_RECOVERY}.</p>
        <Link to={CAMP_PATH.MANAGE} className="btn secondary">
          Back to {NAV.CAMP_MANAGE}
        </Link>
      </div>
    );
  }

  return <CampRecoveryPanel enabled standalone />;
}
