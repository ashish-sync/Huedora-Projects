import { useRef } from 'react';
import { createPortal } from 'react-dom';
import useFocusTrap from '../../../components/ui/useFocusTrap.js';
import {
  CANCELLATION_SOURCE_OPTIONS,
  closureSubReasonRequiresRemarks,
  getAvailableClosureTypes,
  getClosureReasonCategories,
  getClosureSubReasons,
  hasSingleClosureReasonCategory,
  isClosureDetailsReady,
  resolveClosureReasonCategory,
  resolveClosureStage,
} from '../constants/campClosure';
import { closeCampModalCopy } from '../utils/campCancelRefuse';
import { StdDateInput, StdTimeInput } from '../../../components/ui/StdDateTimeInputs.jsx';

const ACTION_COPY = {
  approve: {
    title: 'Approve camp',
    message: 'Are you sure you want to approve this camp?',
    confirmLabel: 'Approve',
    confirmClass: '',
  },
  reject: {
    title: 'Refuse camp',
    message: 'Provide a mandatory reason before refusing this camp request.',
    confirmLabel: 'Refuse',
    confirmClass: 'danger',
    requiresReason: true,
    reasonLabel: 'Refusal reason',
    reasonPlaceholder: 'Enter why this request is being refused',
  },
  requestInformation: {
    title: 'Request more information',
    message: 'Ask the requester to update or clarify details before approval.',
    confirmLabel: 'Send request',
    confirmClass: '',
    requiresReason: true,
    reasonLabel: 'Information needed',
    reasonPlaceholder: 'Describe what information is required',
  },
  delete: {
    title: 'Delete camp',
    message: 'This archives the camp. A deletion remark is required for the audit trail.',
    confirmLabel: 'Delete',
    confirmClass: 'danger',
    requiresReason: true,
    reasonLabel: 'Deletion remark',
    reasonPlaceholder: 'Why is this being deleted?',
  },
  cancel: {
    title: 'Cancel camp',
    message: 'Choose who cancelled this camp and add a remark.',
    confirmLabel: 'Cancel camp',
    confirmClass: 'danger',
  },
  closeCamp: {
    title: 'Cancel camp',
    message: 'Choose how to close this camp and select a reason code.',
    confirmLabel: 'Confirm cancellation',
    confirmClass: 'danger',
  },
  execute: {
    title: 'Mark executed',
    message: 'Are you sure you want to mark this camp as executed?',
    confirmLabel: 'Mark executed',
    confirmClass: '',
  },
  submitReview: {
    title: 'Re-submit camp',
    message: 'Are you sure you want to re-submit this camp for review?',
    confirmLabel: 'Re-submit',
    confirmClass: '',
  },
};

const BULK_ACTION_COPY = {
  approve: {
    title: 'Approve selected camps',
    message: (count) => `Approve ${count} selected camp${count === 1 ? '' : 's'}?`,
    confirmLabel: 'Approve selected',
    confirmClass: '',
  },
  reject: {
    title: 'Refuse selected camps',
    message: (count) => `Provide a mandatory reason before refusing ${count} selected camp${count === 1 ? '' : 's'}.`,
    confirmLabel: 'Refuse selected',
    confirmClass: 'danger',
    requiresReason: true,
    reasonLabel: 'Refusal reason',
    reasonPlaceholder: 'Enter why these requests are being refused',
  },
  delete: {
    title: 'Delete selected camps',
    message: (count) => `Delete ${count} selected camp${count === 1 ? '' : 's'}? This archives them. One remark applies to all.`,
    confirmLabel: 'Delete selected',
    confirmClass: 'danger',
    requiresReason: true,
    reasonLabel: 'Deletion remark',
    reasonPlaceholder: 'Why are these being deleted?',
  },
  execute: {
    title: 'Mark selected executed',
    message: (count) => `Mark ${count} selected camp${count === 1 ? '' : 's'} as executed?`,
    confirmLabel: 'Mark executed',
    confirmClass: '',
  },
  confirmPayment: {
    title: 'Confirm payment',
    message: (count) => `Confirm payment for ${count} selected camp${count === 1 ? '' : 's'}?`,
    confirmLabel: 'Confirm Payment',
    confirmClass: '',
  },
  hold: {
    title: 'Hold payment',
    message: (count) => `Provide a Hold Remark before placing ${count} selected camp${count === 1 ? '' : 's'} on Hold.`,
    confirmLabel: 'Hold',
    confirmClass: 'danger',
    requiresReason: true,
    reasonLabel: 'Hold Remark',
    reasonPlaceholder: 'Required for Hold',
  },
  unhold: {
    title: 'Unhold payment',
    message: (count) => `Provide an Unhold Remark before releasing Hold on ${count} selected camp${count === 1 ? '' : 's'}.`,
    confirmLabel: 'Unhold',
    confirmClass: '',
    requiresReason: true,
    reasonLabel: 'Unhold Remark',
    reasonPlaceholder: 'Required for Unhold',
  },
  releaseHold: {
    title: 'Unhold payment',
    message: (count) => `Provide an Unhold Remark before releasing Hold on ${count} selected camp${count === 1 ? '' : 's'}.`,
    confirmLabel: 'Unhold',
    confirmClass: '',
    requiresReason: true,
    reasonLabel: 'Unhold Remark',
    reasonPlaceholder: 'Required for Unhold',
  },
  submitToFinance: {
    title: 'Submit to Finance One',
    message: (count) => `Submit ${count} selected camp${count === 1 ? '' : 's'} to Finance One?`,
    confirmLabel: 'Submit to Finance One',
    confirmClass: '',
  },
  saveFinancialChanges: {
    title: 'Bulk Save Changes',
    message: (count) => (
      `Run Financial → Save Changes for ${count} selected Confirmed Payment camp`
      + `${count === 1 ? '' : 's'}? Seeds empty Camp Amount from Contact Directory and saves `
      + 'totals like opening Edit and clicking Save Changes. Does not change payment status.'
    ),
    confirmLabel: 'Save Changes',
    confirmClass: '',
  },
  saveConfirmedFinancialAll: {
    title: 'Save all Confirmed Payment camps',
    message: () => (
      'Find all Financial camps under Confirmed Payment / Validation Completed in the current date '
      + 'range (up to 5,000) and run Financial → Save Changes on each — same as Edit → Save Changes. '
      + 'Does not change payment status. Travelling / Overtime / Other that were never saved cannot be recovered.'
    ),
    confirmLabel: 'Save all Confirmed Payment',
    confirmClass: '',
  },
};

const CANCEL_OPTIONS = [
  { value: 'brand', label: 'Cancel by Brand', description: 'The brand requested this camp be cancelled.' },
  { value: 'khw', label: 'Cancel by KHW', description: 'KHW cancelled this camp internally.' },
];

function CampSummary({ camp, compact = false }) {
  if (!camp) return null;

  if (compact) {
    const parts = [
      camp.campId,
      camp.clientName,
      camp.campaignName,
    ].filter(Boolean);
    if (!parts.length) return null;
    return (
      <p className="modal-camp-summary-compact" title={parts.join(' · ')}>
        {parts.join(' · ')}
      </p>
    );
  }

  return (
    <div className="modal-camp-summary modal-camp-summary-grid">
      {camp.campId && (
        <div className="modal-camp-summary-row">
          <span>Camp ID</span>
          <strong>{camp.campId}</strong>
        </div>
      )}
      <div className="modal-camp-summary-row">
        <span>Client</span>
        <strong>{camp.clientName || '—'}</strong>
      </div>
      <div className="modal-camp-summary-row">
        <span>Division</span>
        <strong>{camp.campaignType || '—'}</strong>
      </div>
      <div className="modal-camp-summary-row">
        <span>Camp</span>
        <strong>{camp.campaignName || '—'}</strong>
      </div>
    </div>
  );
}

function confirmButtonClass(confirmClass) {
  if (confirmClass === 'danger') return 'btn btn-danger';
  return 'btn btn-primary';
}

export function CampActionConfirmModal({
  request,
  cancelDetails,
  closureDetails,
  reasonDetails,
  onCancelDetailsChange,
  onClosureDetailsChange,
  onReasonDetailsChange,
  onConfirm,
  onCancel,
  loading = false,
}) {
  const panelRef = useRef(null);
  useFocusTrap(panelRef, Boolean(request), { preferField: false });
  if (!request) return null;

  const isBulk = request.mode === 'bulk';
  const copy = isBulk
    ? BULK_ACTION_COPY[request.action]
    : ACTION_COPY[request.action];

  if (!copy) return null;

  const closureStage = request.stage || request.camp?.lifecycleStage || 'request';
  const message = isBulk ? copy.message(request.count) : copy.message;
  const closeCopy = !isBulk && request.action === 'closeCamp' && request.camp
    ? closeCampModalCopy(request.camp, closureStage, closureDetails?.closureType || '')
    : null;
  const dialogTitle = closeCopy?.title || copy.title;
  const dialogMessage = closeCopy?.message || message;
  const confirmLabel = loading ? 'Processing...' : (closeCopy?.confirmLabel || copy.confirmLabel);
  const showCancelForm = !isBulk && request.action === 'cancel' && cancelDetails;
  const showClosureForm = !isBulk && request.action === 'closeCamp' && closureDetails;
  const showReasonForm = Boolean(copy.requiresReason && reasonDetails);
  const availableClosureTypes = request.camp
    ? getAvailableClosureTypes(request.camp, closureStage)
    : [];
  const effectiveClosureType = closureDetails?.closureType || availableClosureTypes[0] || '';
  const effectiveReasonCategory = showClosureForm
    ? resolveClosureReasonCategory(
      effectiveClosureType,
      closureDetails?.reasonCategory,
      request.camp,
      closureStage,
    )
    : '';
  const showClosureReasonCategory = showClosureForm
    && effectiveClosureType
    && !hasSingleClosureReasonCategory(effectiveClosureType, request.camp, closureStage);
  const showCancellationMeta = showClosureForm
    && resolveClosureStage(request.camp, closureStage) === 'execution';
  const cancelReady = !showCancelForm
    || (cancelDetails.cancelledBy && String(cancelDetails.remarks || '').trim());
  const closureReady = !showClosureForm || isClosureDetailsReady(closureDetails, request.camp, closureStage);
  const reasonReady = !showReasonForm || String(reasonDetails.reason || '').trim();
  const confirmDisabled = loading || !cancelReady || !closureReady || !reasonReady;
  const modalClassName = (showCancelForm || showClosureForm || showReasonForm)
    ? 'modal-card modal-card-cancel'
    : 'modal-card';

  const modal = (
    <div className="camp-ops-root camp-info-portal-root">
      <div className="modal-overlay camp-info-modal-overlay" onClick={loading ? undefined : onCancel}>
        <div
          ref={panelRef}
          tabIndex={-1}
          className={modalClassName}
          role="dialog"
          aria-modal="true"
          aria-labelledby="camp-action-modal-title"
          onClick={(e) => e.stopPropagation()}
        >
          <div className={modalClassName.includes('modal-card-cancel') ? 'modal-card-body' : undefined}>
            <h2 id="camp-action-modal-title">{dialogTitle}</h2>
            {!showCancelForm && !showClosureForm && !showReasonForm && <p className="modal-message">{dialogMessage}</p>}

            {!isBulk && request.camp && !showCancelForm && !showClosureForm && !showReasonForm && (
              <div className="modal-camp-summary">
                <div><strong>Client:</strong> {request.camp.clientName || '—'}</div>
                <div><strong>Camp:</strong> {request.camp.campaignName || '—'}</div>
              </div>
            )}

            {showReasonForm && (
              <>
                {message ? <p className="modal-message">{message}</p> : null}
                <CampSummary camp={request.camp} compact />
                <label className="modal-cancel-remark-field">
                  {copy.reasonLabel}
                  <textarea
                    rows={3}
                    value={reasonDetails.reason}
                    placeholder={copy.reasonPlaceholder}
                    onChange={(e) => onReasonDetailsChange({
                      ...reasonDetails,
                      reason: e.target.value,
                    })}
                    required
                  />
                </label>
              </>
            )}

            {showClosureForm && (
              <>
                <CampSummary camp={request.camp} compact />

                <div className="modal-cancel-form modal-closure-form">
                  {/* Closure type is already chosen via Execution Status — start at Reason. */}
                  {!effectiveClosureType && availableClosureTypes.length > 1 ? (
                    <label className="modal-cancel-remark-field">
                      Closure type
                      <select
                        value={closureDetails.closureType}
                        onChange={(e) => onClosureDetailsChange({
                          ...closureDetails,
                          closureType: e.target.value,
                          reasonCategory: resolveClosureReasonCategory(
                            e.target.value,
                            '',
                            request.camp,
                            closureStage,
                          ),
                          subReason: '',
                          remarks: '',
                        })}
                        required
                      >
                        <option value="">Select type</option>
                        {availableClosureTypes.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </label>
                  ) : null}

                  <div className={`modal-closure-fields${showClosureReasonCategory ? ' modal-closure-fields--split' : ''}`}>
                    {showClosureReasonCategory ? (
                      <label className="modal-cancel-remark-field">
                        Reason
                        <select
                          value={closureDetails.reasonCategory}
                          onChange={(e) => onClosureDetailsChange({
                            ...closureDetails,
                            closureType: effectiveClosureType,
                            reasonCategory: e.target.value,
                            subReason: '',
                            remarks: '',
                          })}
                          required
                          disabled={!effectiveClosureType}
                        >
                          <option value="">Select reason</option>
                          {getClosureReasonCategories(effectiveClosureType, request.camp, closureStage).map((category) => (
                            <option key={category} value={category}>{category}</option>
                          ))}
                        </select>
                      </label>
                    ) : null}

                    <label className="modal-cancel-remark-field">
                      {showClosureReasonCategory ? 'Sub-reason' : 'Reason'}
                      <select
                        value={closureDetails.subReason}
                        onChange={(e) => onClosureDetailsChange({
                          ...closureDetails,
                          closureType: effectiveClosureType,
                          reasonCategory: effectiveReasonCategory,
                          subReason: e.target.value,
                          remarks: closureSubReasonRequiresRemarks(e.target.value)
                            ? closureDetails.remarks
                            : '',
                        })}
                        required
                        disabled={!effectiveReasonCategory}
                      >
                        <option value="">Select {showClosureReasonCategory ? 'sub-reason' : 'reason'}</option>
                        {getClosureSubReasons(
                          effectiveClosureType,
                          effectiveReasonCategory,
                        ).map((item) => (
                          <option key={item.value} value={item.value}>{item.label}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {closureSubReasonRequiresRemarks(closureDetails.subReason) && (
                    <label className="modal-cancel-remark-field">
                      {closureDetails.subReason === 'other_request_issues'
                        ? 'Comment'
                        : 'Remarks'}
                      <textarea
                        rows={2}
                        value={closureDetails.remarks}
                        placeholder={
                          closureDetails.subReason === 'other_request_issues'
                            ? 'Specify the request issue'
                            : 'Required for this sub-reason'
                        }
                        onChange={(e) => onClosureDetailsChange({
                          ...closureDetails,
                          closureType: effectiveClosureType,
                          reasonCategory: effectiveReasonCategory,
                          remarks: e.target.value,
                        })}
                        required
                      />
                    </label>
                  )}

                  {showCancellationMeta
                    && !String(closureDetails.chargeableStatus || request.camp?.chargeableStatus || '').trim() ? (
                      <p className="modal-cancel-remark-hint" role="status">
                        Set Chargeable Status on the Execution form before confirming cancellation.
                      </p>
                    ) : null}

                  {showCancellationMeta ? (
                    <>
                      <fieldset className="modal-cancel-when-field">
                        <legend>When cancelled?</legend>
                        <div className="modal-cancel-when-row">
                          <label>
                            Date
                            <StdDateInput
                             
                              value={closureDetails.cancelledAtDate || ''}
                              onChange={(e) => onClosureDetailsChange({
                                ...closureDetails,
                                cancelledAtDate: e.target.value,
                              })}
                              required
                            />
                          </label>
                          <label>
                            Time
                            <StdTimeInput
                             
                              value={closureDetails.cancelledAtTime || ''}
                              onChange={(e) => onClosureDetailsChange({
                                ...closureDetails,
                                cancelledAtTime: e.target.value,
                              })}
                              required
                            />
                          </label>
                        </div>
                      </fieldset>

                      <label className="modal-cancel-remark-field">
                        Source
                        <select
                          value={closureDetails.cancellationSource || ''}
                          onChange={(e) => onClosureDetailsChange({
                            ...closureDetails,
                            cancellationSource: e.target.value,
                            cancellationSourceOther: e.target.value === 'Others'
                              ? (closureDetails.cancellationSourceOther || '')
                              : '',
                          })}
                          required
                        >
                          <option value="">Select source</option>
                          {CANCELLATION_SOURCE_OPTIONS.map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      </label>

                      {closureDetails.cancellationSource === 'Others' ? (
                        <label className="modal-cancel-remark-field">
                          Specify source
                          <input
                            type="text"
                            value={closureDetails.cancellationSourceOther || ''}
                            placeholder="Specify if others"
                            maxLength={120}
                            onChange={(e) => onClosureDetailsChange({
                              ...closureDetails,
                              cancellationSourceOther: e.target.value,
                            })}
                            required
                          />
                        </label>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </>
            )}

            {showCancelForm && (
              <>
                <CampSummary camp={request.camp} compact />

                <div className="modal-cancel-form">
                  <label className="modal-cancel-remark-field">
                    Cancelled by
                    <select
                      value={cancelDetails.cancelledBy}
                      onChange={(e) => onCancelDetailsChange({
                        ...cancelDetails,
                        cancelledBy: e.target.value,
                      })}
                      required
                    >
                      {CANCEL_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="modal-cancel-remark-field">
                    Remark
                    <textarea
                      rows={3}
                      value={cancelDetails.remarks}
                      placeholder="Reason for cancellation"
                      onChange={(e) => onCancelDetailsChange({
                        ...cancelDetails,
                        remarks: e.target.value,
                      })}
                      required
                    />
                  </label>
                </div>
              </>
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn secondary" onClick={onCancel} disabled={loading}>
              Cancel
            </button>
            <button
              type="button"
              className={confirmButtonClass(copy.confirmClass)}
              onClick={onConfirm}
              disabled={confirmDisabled}
              aria-disabled={confirmDisabled}
            >
              {loading ? 'Processing...' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
