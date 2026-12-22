import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useFocusTrap from '../../../components/ui/useFocusTrap.js';
import { AlertBadge, RequestReviewStatusBadge } from './DashboardWidgets';
import { formatClosureSummary } from '../constants/campClosure';
import { formatDateTimeDDMMYYYY, formatOverdueExecutionMessage } from '../utils/dateFormat';

function formatDateTime(value) {
  return formatDateTimeDDMMYYYY(value);
}

function formatCancelledBy(value) {
  if (value === 'brand') return 'Client';
  if (value === 'khw') return 'Tylo';
  return value || '—';
}

function DetailRow({ label, children, alert = false }) {
  return (
    <div className={`camp-info-detail-row${alert ? ' camp-info-detail-row-alert' : ''}`}>
      <dt className="camp-info-label">{label}</dt>
      <dd className="camp-info-value">{children}</dd>
    </div>
  );
}

function SectionDivider() {
  return <div className="camp-info-divider" role="separator" />;
}

/** Read-only details of one camp, and asking its requester for more information. */
export function CampInfoDialog({ camp, hasPermission, onAction, showStageActions = true, onClose }) {
  const panelRef = useRef(null);
  useFocusTrap(panelRef, true, { preferField: false });
  useEffect(() => {
    function handleEscape(event) {
      if (event.key === 'Escape') onClose();
    }

    document.addEventListener('keydown', handleEscape);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, []);

  const approvalBlockers = camp.status === 'pending_review' ? (camp.approvalBlockers || []) : [];
  const hasApprovalAlert = approvalBlockers.length > 0;
  const showRequestInformation = showStageActions && camp.status === 'pending_review' && hasPermission('camps:approve');
  const closureSummary = formatClosureSummary(camp);
  const hasOverdueNotice = camp.isOverdue && camp.endsAt;
  const hasAlert = camp.alertLevel && camp.alertLevel !== 'none';
  const hasDetails = camp.submittedAt
    || camp.requestReviewStatusLabel
    || camp.requestReviewStatus
    || camp.informationRequestNote
    || camp.rejectionReason
    || closureSummary
    || hasOverdueNotice
    || (camp.status === 'cancelled' && (camp.cancelledBy || camp.cancelledAt || camp.remarks))
    || hasAlert;
  const hasActions = showRequestInformation;
  const showEmptyState = !hasApprovalAlert && !hasDetails && !hasActions;

  function runAction(action) {
    onClose();
    onAction(camp._id, action);
  }

  return createPortal(
    <div className="camp-ops-root camp-info-portal-root">
      <div
        className="modal-overlay camp-info-modal-overlay"
        onClick={onClose}
      >
        <div
          ref={panelRef}
          tabIndex={-1}
          className="modal-card camp-info-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="camp-info-modal-title"
          onClick={(event) => event.stopPropagation()}
        >
          <header className="camp-info-modal-header">
            <div className="camp-info-modal-heading">
              <h2 id="camp-info-modal-title">Camp details</h2>
              {camp.campId && (
                <p className="camp-info-modal-subtitle">{camp.campId}</p>
              )}
            </div>
            <button
              type="button"
              className="camp-info-modal-close"
              aria-label="Close camp details"
              onClick={onClose}
            >
              ×
            </button>
          </header>

          <div className="camp-info-modal-body">
            {hasApprovalAlert && (
              <section className="camp-info-section camp-info-section-alert" aria-label="Approval alerts">
                <p className="camp-info-section-title">Approval alert</p>
                <ul className="camp-info-blocker-list">
                  {approvalBlockers.map((message) => (
                    <li key={message} className="camp-info-blocker-item">
                      <span className="camp-info-blocker-icon" aria-hidden="true">!</span>
                      <span>{message}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {hasDetails && (
              <section className="camp-info-section camp-info-details" aria-label="Camp information">
                <dl className="camp-info-details-list">
                  {camp.submittedAt && (
                    <DetailRow label="Submitted">{formatDateTime(camp.submittedAt)}</DetailRow>
                  )}
                  {(camp.requestReviewStatusLabel || camp.requestReviewStatus) && (
                    <DetailRow label="Request status">
                      <RequestReviewStatusBadge camp={camp} />
                    </DetailRow>
                  )}
                  {camp.informationRequestNote && (
                    <DetailRow label="Info requested">{camp.informationRequestNote}</DetailRow>
                  )}
                  {camp.rejectionReason && (
                    <DetailRow label="Refusal reason">{camp.rejectionReason}</DetailRow>
                  )}
                  {closureSummary && (
                    <DetailRow label="Closure">{closureSummary}</DetailRow>
                  )}
                  {hasOverdueNotice && (
                    <DetailRow label="Overdue" alert>
                      {formatOverdueExecutionMessage(camp.endsAt)}
                    </DetailRow>
                  )}
                  {camp.status === 'cancelled' && camp.cancelledBy && (
                    <DetailRow label="Cancelled by">{formatCancelledBy(camp.cancelledBy)}</DetailRow>
                  )}
                  {camp.status === 'cancelled' && camp.cancelledAt && (
                    <DetailRow label="Cancelled at">{formatDateTime(camp.cancelledAt)}</DetailRow>
                  )}
                  {camp.status === 'cancelled' && camp.remarks && (
                    <DetailRow label="Cancel remark">{camp.remarks}</DetailRow>
                  )}
                  {hasAlert && (
                    <DetailRow label="Alert" alert>
                      <AlertBadge alertLevel={camp.alertLevel} alertReason={camp.alertReason} />
                    </DetailRow>
                  )}
                </dl>
                {camp.alertReason && hasAlert && (
                  <p className="camp-info-note">{camp.alertReason}</p>
                )}
              </section>
            )}

            {showEmptyState && (
              <p className="camp-info-note camp-info-empty">No extra details for this camp.</p>
            )}
          </div>

          {hasActions && (
            <footer className="camp-info-modal-footer">
              <div className="camp-info-actions">
                {showRequestInformation && (
                  <button type="button" className="btn secondary btn-compact" onClick={() => runAction('requestInformation')}>
                    Request more information
                  </button>
                )}
              </div>
            </footer>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The "i" button that opens the details of a camp. */
export function CampRowInfoMenu(props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="camp-info-menu">
      <button
        type="button"
        className="camp-info-btn"
        aria-label="Camp details and actions"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        i
      </button>
      {open ? <CampInfoDialog {...props} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
