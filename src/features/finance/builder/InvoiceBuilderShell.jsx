import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, PanelRight } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../shared/auth.jsx';
import { usePreviewScale } from '../documentGenerator/usePreviewScale.js';
import { canApproveCommercialDocument } from './commercialApproval.js';
import { exportDocumentPdf, printDocumentPreview } from './exportInvoicePdf.js';
import ModalShell from '../../../components/ui/ModalShell.jsx';
import WatchFollowButton from '../../notifications/WatchFollowButton.jsx';
import CorrectDocumentNumberModal from './CorrectDocumentNumberModal.jsx';
import { displayCommercialStage, isDraftingStage, isIssuedStage, normalizeCommercialStage } from '../commercialPaymentStatus.js';
import { formatDateTime, formatTime } from '../../../shared/dateFormat.js';
import './export-invoice.css';
import './builder.css';
import './phoneForm.css';
import '../../notifications/notifications.css';
import CloseButton from '../../../components/ui/CloseButton.jsx';

const PHONE_QUERY = '(max-width: 768px)';
const phoneMedia = () => (typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY) : null);
const watchPhone = (onChange) => {
  const media = phoneMedia();
  media?.addEventListener?.('change', onChange);
  return () => media?.removeEventListener?.('change', onChange);
};
const isPhoneNow = () => Boolean(phoneMedia()?.matches);

function SaveIndicator({ state, savedAt, status, docId }) {
  // Stage is shown once via the status pill — never duplicate it here.
  if (!isDraftingStage(status)) return null;
  if (state === 'saving') {
    return <span className="ib-save ib-save--saving">Saving…</span>;
  }
  if (state === 'saved' && savedAt) {
    return (
      <span className="ib-save ib-save--saved" title={formatDateTime(savedAt)}>
        Saved {formatTime(savedAt)}
      </span>
    );
  }
  if (!docId) {
    return (
      <span className="ib-save ib-save--idle" title="Draft is created after at least 2 fields are filled">
        Not saved yet
      </span>
    );
  }
  return <span className="ib-save ib-save--idle">Autosaving</span>;
}

function ShortcutsModal({ open, onClose, newDocLabel = 'New document' }) {
  if (!open) return null;
  const mod = navigator.platform?.includes('Mac') ? '⌘' : 'Ctrl';
  const rows = [
    [`${mod} + \\`, 'Toggle edit panel'],
    [`${mod} + P`, 'Print'],
    [`${mod} + S`, 'Download PDF'],
    [`${mod} + Shift + N`, newDocLabel],
    ['?', 'Show shortcuts'],
  ];
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      titleId="ib-shortcuts-title"
      overlayClassName="ib-modal-backdrop"
      panelClassName="ib-modal"
    >
      <div className="ib-modal-head">
        <h2 id="ib-shortcuts-title">Keyboard shortcuts</h2>
        <CloseButton onClick={onClose} />
      </div>
      <ul className="ib-shortcuts">
        {rows.map(([key, desc]) => (
          <li key={key}>
            <kbd>{key}</kbd>
            <span>{desc}</span>
          </li>
        ))}
      </ul>
    </ModalShell>
  );
}

export default function InvoiceBuilderShell({
  docTypeLabel = 'Invoice',
  newDocLabel = 'New',
  newDocShortcutLabel = 'New document',
  panelAriaLabel = 'Document fields',
  exportFilePrefix = 'document',
  docNumber,
  status = 'Draft',
  grandTotal,
  saveState,
  savedAt,
  docId = null,
  error,
  busyAction = '',
  readOnly = false,
  loadingDoc = false,
  panelOpen,
  onTogglePanel,
  onPrint,
  onSaveNow,
  onSubmit,
  onApprove,
  onReject,
  onCancel,
  onNewInvoice,
  shortcutsOpen,
  onShortcutsClose,
  onShowShortcuts,
  exportRef,
  printRef,
  panel,
  children,
  /** 'landscape' (default) or 'portrait' — Purchase Order uses portrait A4. */
  pageOrientation = 'landscape',
  docMeta = null,
  orgList = [],
  orgProfileId = 'default',
  onOrgProfileIdChange,
  onCorrectDocumentNumber,
  documentType = '',
  documentCode = '',
  documentDate = '',
}) {
  const previewRef = useRef(null);
  const autoPrintStarted = useRef(false);
  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const { wrapRef, scale, zoomIn, zoomOut, resetZoom, fitToWidth, pagePx } = usePreviewScale({
    orientation: pageOrientation,
  });
  // A whole A4 page is too small to type on at phone width, so phones start on a one-column form.
  // It is the same document restyled; PDF and print copy the page out of here, so they stay A4.
  const isPhone = useSyncExternalStore(watchPhone, isPhoneNow, () => false);
  const [phoneView, setPhoneView] = useState('form');
  const showForm = isPhone && phoneView === 'form';
  const { user, can, isAdmin } = useAuth();
  const admin = Boolean(isAdmin?.());
  const [correctOpen, setCorrectOpen] = useState(false);
  const [correctBusy, setCorrectBusy] = useState(false);
  const [correctError, setCorrectError] = useState('');
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const approvalSubject =
    docMeta?.approvalSubject ||
    (docMeta?.submittedById || docMeta?.createdById
      ? { _id: docMeta.submittedById || docMeta.createdById }
      : null);
  const canApprove = canApproveCommercialDocument(user, approvalSubject, can);
  const isDraftLike = isDraftingStage(status);
  const isSubmitted = status === 'Submitted';
  const isIssued = isIssuedStage(status);
  const isCancelled = normalizeCommercialStage(status) === 'Cancelled';
  const wantsPrint = searchParams.get('print') === '1';

  useEffect(() => {
    const id = requestAnimationFrame(() => fitToWidth());
    return () => cancelAnimationFrame(id);
  }, [panelOpen, fitToWidth, pageOrientation, showForm]);

  const handleSaveAndExport = useCallback(async () => {
    setExporting(true);
    try {
      await onSaveNow?.();
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
      const el = previewRef.current;
      if (!el) throw new Error('Preview not ready');
      await exportDocumentPdf(el, `${docNumber || exportFilePrefix}.pdf`, {
        orientation: pageOrientation,
      });
    } catch (err) {
      console.error('Save & export failed', err);
      setActionError(err?.message || 'PDF download failed');
    } finally {
      setExporting(false);
    }
  }, [docNumber, exportFilePrefix, onSaveNow, pageOrientation]);

  const handlePrint = useCallback(async () => {
    const el = previewRef.current;
    const title = [docTypeLabel, docNumber].filter(Boolean).join(' ').trim() || docTypeLabel;
    setPrinting(true);
    try {
      if (el) {
        await printDocumentPreview(el, { title, orientation: pageOrientation });
        return;
      }
      if (onPrint) {
        onPrint();
        return;
      }
      const prevTitle = document.title;
      document.title = title;
      try {
        window.print();
      } finally {
        document.title = prevTitle;
      }
    } catch (err) {
      console.error('Print failed', err);
      setActionError(err?.message || 'Print failed');
    } finally {
      setPrinting(false);
    }
  }, [docNumber, docTypeLabel, onPrint, pageOrientation]);

  useEffect(() => {
    if (exportRef) {
      exportRef.current = handleSaveAndExport;
    }
  }, [exportRef, handleSaveAndExport]);

  useEffect(() => {
    if (printRef) {
      printRef.current = handlePrint;
    }
  }, [printRef, handlePrint]);

  // Billing Center "Print" opens the builder with ?print=1 — same pipeline as toolbar Print.
  useEffect(() => {
    if (!wantsPrint || loadingDoc || autoPrintStarted.current) return undefined;
    const timer = window.setTimeout(() => {
      if (!previewRef.current || autoPrintStarted.current) return;
      autoPrintStarted.current = true;
      handlePrint().finally(() => {
        const next = new URLSearchParams(searchParams);
        next.delete('print');
        const qs = next.toString();
        navigate(`${window.location.pathname}${qs ? `?${qs}` : ''}`, { replace: true });
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [wantsPrint, loadingDoc, handlePrint, navigate, searchParams]);

  const shellClass = `ib-shell${panelOpen ? ' ib-shell--panel-open' : ''}${readOnly ? ' ib-shell--readonly' : ''}`;
  const busy = Boolean(busyAction) || exporting || printing || loadingDoc;
  const resolvedStatus = displayCommercialStage(status || 'Draft');
  const stageSlug = normalizeCommercialStage(status || 'Draft').toLowerCase();
  const hasDocNumber = Boolean(String(docNumber || '').trim());
  const toolbarDocLabel = hasDocNumber ? docNumber : 'Untitled';
  const showStatusPill = !isDraftingStage(status);

  return (
    <div className={shellClass}>
      <header className="ib-toolbar">
        <div className="ib-toolbar-left">
          <Link to="/finance-one/billing" className="ib-icon-btn" title="Back to Billing Center" aria-label="Back">
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className="ib-toolbar-title ib-toolbar-title--inline">
            <span className="ib-toolbar-label">{docTypeLabel}</span>
            <span className="ib-toolbar-sep" aria-hidden="true">
              ·
            </span>
            <span className="ib-toolbar-doc" title={toolbarDocLabel}>
              {toolbarDocLabel}
            </span>
            {showStatusPill ? (
              <span className={`ib-status-pill ib-status-pill--${stageSlug}`}>
                {resolvedStatus}
              </span>
            ) : null}
          </div>
          <SaveIndicator state={saveState} savedAt={savedAt} status={status} docId={docId} />
          {orgList?.length ? (
            <label className="ib-org-picker" title="Issuing organisation">
              <span className="ib-org-picker-label">Org</span>
              <select
                value={orgProfileId || 'default'}
                disabled={busy || !isDraftLike || !onOrgProfileIdChange}
                onChange={(e) => onOrgProfileIdChange?.(e.target.value)}
              >
                {orgList.map((org) => {
                  const id = String(org._id || org.id);
                  return (
                    <option key={id} value={id}>
                      {org.name || org.legalName || id}
                      {org.isDefault ? ' (default)' : ''}
                    </option>
                  );
                })}
              </select>
            </label>
          ) : null}
        </div>

        <div className="ib-toolbar-center">
          <div className="ib-toolbar-cluster">
            {grandTotal != null ? (
              <span className="ib-total-pill">
                <span className="ib-total-label">Total</span>
                <span className="ib-total-value">₹ {grandTotal}</span>
              </span>
            ) : null}
            {isPhone ? (
              <div className="ib-view-switch" role="group" aria-label="Document view">
                <button type="button" aria-pressed={showForm} onClick={() => setPhoneView('form')}>
                  {readOnly ? 'Details' : 'Edit'}
                </button>
                <button type="button" aria-pressed={!showForm} onClick={() => setPhoneView('page')}>
                  Page
                </button>
              </div>
            ) : null}
            {showForm ? null : (
            <div className="ib-zoom" role="group" aria-label="Zoom">
              <button type="button" className="ib-zoom-btn" onClick={zoomOut} aria-label="Zoom out">
                −
              </button>
              <button type="button" className="ib-zoom-pct" onClick={resetZoom} title="Fit page to canvas">
                {Math.round(scale * 100)}%
              </button>
              <button type="button" className="ib-zoom-btn" onClick={zoomIn} aria-label="Zoom in">
                +
              </button>
            </div>
            )}
          </div>
        </div>

        <div className="ib-toolbar-right">
          {docId ? <WatchFollowButton entityType="FinanceCommercialDocument" entityId={docId} /> : null}

          {/* Issued / Cancelled: New · Download · Print · Cancel */}
          {isIssued || isCancelled ? (
            <button type="button" className="ib-text-btn" onClick={onNewInvoice} title={newDocLabel} disabled={busy}>
              {newDocLabel}
            </button>
          ) : null}
          {isIssued || isCancelled ? (
            <button
              type="button"
              className="ib-text-btn"
              disabled={busy}
              onClick={handleSaveAndExport}
              title="Download PDF (⌘S)"
            >
              {exporting ? 'Preparing…' : 'Download'}
            </button>
          ) : null}
          {isIssued || isCancelled ? (
            <button type="button" className="ib-text-btn" onClick={handlePrint} title="Print (⌘P)" disabled={busy}>
              {printing ? 'Preparing…' : 'Print'}
            </button>
          ) : null}
          {admin && (isIssued || isCancelled) && onCorrectDocumentNumber ? (
            <button
              type="button"
              className="ib-text-btn"
              disabled={busy}
              onClick={() => {
                setCorrectError('');
                setCorrectOpen(true);
              }}
              title="Correct issued document number"
            >
              Correct number
            </button>
          ) : null}

          {/* Drafting: Request Approval */}
          {isDraftLike && onSubmit ? (
            <button
              type="button"
              className="ib-primary-btn"
              disabled={busy}
              onClick={() => onSubmit?.()}
              title="Send to your Reporting Manager for approval"
            >
              {busyAction === 'submit' ? 'Sending…' : 'Request Approval'}
            </button>
          ) : null}

          {/* Submitted: approver actions */}
          {isSubmitted && canApprove && onApprove ? (
            <button
              type="button"
              className="ib-primary-btn"
              disabled={busy}
              onClick={() => onApprove?.()}
              title="Approve document"
            >
              {busyAction === 'approve' ? 'Approving…' : 'Approve'}
            </button>
          ) : null}
          {isSubmitted && canApprove && onReject ? (
            <button
              type="button"
              className="ib-text-btn"
              disabled={busy}
              onClick={() => onReject?.()}
              title="Reject to draft"
            >
              {busyAction === 'reject' ? 'Rejecting…' : 'Reject'}
            </button>
          ) : null}
          {isSubmitted && !canApprove ? (
            <span
              className="ib-save ib-save--idle"
              title="Awaiting Reporting Manager, or Director / Business Head / Admin"
            >
              Awaiting approval
            </span>
          ) : null}

          {/* Cancel — Drafting, Submitted, or Issued (not already Cancelled) */}
          {!isCancelled && onCancel ? (
            <button
              type="button"
              className="ib-text-btn ib-text-btn--danger"
              disabled={busy}
              onClick={() => setConfirmCancelOpen(true)}
              title="Cancel document"
            >
              {busyAction === 'cancel' ? 'Cancelling…' : 'Cancel'}
            </button>
          ) : null}

          <button
            type="button"
            className={`ib-icon-btn ib-panel-btn${panelOpen ? ' is-active' : ''}`}
            onClick={onTogglePanel}
            title="Toggle panel (⌘\)"
            aria-label={panelOpen ? 'Hide edit panel' : 'Show edit panel'}
            aria-pressed={panelOpen}
          >
            <PanelRight size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      {error ? (
        <div className="ib-error-banner" role="alert">
          {error}
        </div>
      ) : null}
      {loadingDoc ? (
        <div className="ib-loading-banner" role="status">
          Loading document…
        </div>
      ) : null}

      <div className="ib-workspace">
        <main className={`ib-canvas${showForm ? ' ib-canvas--form' : ''}`} ref={wrapRef}>
          <div className="ib-canvas-viewport">
            <div
              className="ib-page-stage"
              style={showForm ? undefined : { width: pagePx.w * scale, height: pagePx.h * scale }}
            >
              <div
                className="ib-page-scaler"
                style={showForm ? undefined : {
                  transform: `scale(${scale})`,
                  width: pagePx.w,
                  height: pagePx.h,
                  transformOrigin: 'top left',
                }}
              >
                {typeof children === 'function' ? children(previewRef) : children}
              </div>
            </div>
          </div>
        </main>

        <aside className={`ib-panel${panelOpen ? ' is-open' : ''}`} aria-label={panelAriaLabel} aria-hidden={!panelOpen}>
          {panel}
        </aside>
      </div>

      {confirmCancelOpen ? (
        <ModalShell
          onClose={() => {
            if (busyAction === 'cancel') return;
            setConfirmCancelOpen(false);
          }}
          titleId="ib-cancel-confirm-title"
          overlayClassName="confirm-backdrop"
          panelClassName="confirm-dialog card"
          closeOnOverlayClick={busyAction !== 'cancel'}
        >
          <h3 id="ib-cancel-confirm-title">Cancel document?</h3>
          <p>Do you want to cancel this?</p>
          <div className="confirm-actions">
            <button
              type="button"
              className="btn secondary"
              disabled={busyAction === 'cancel'}
              onClick={() => setConfirmCancelOpen(false)}
            >
              No
            </button>
            <button
              type="button"
              className="btn danger"
              disabled={busy}
              onClick={() => {
                setConfirmCancelOpen(false);
                onCancel?.();
              }}
            >
              Yes
            </button>
          </div>
        </ModalShell>
      ) : null}
      <ShortcutsModal open={shortcutsOpen} onClose={onShortcutsClose} newDocLabel={newDocShortcutLabel} />
      {actionError ? (
        <ModalShell
          open={Boolean(actionError)}
          onClose={() => setActionError('')}
          title="Operation Failed"
          overlayClassName="modal-overlay"
          panelClassName="modal-card--sm"
        >
          <div className="modal-body" style={{ padding: '16px 0' }}>
            <p className="modal-message">{actionError}</p>
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setActionError('')}
            >
              OK
            </button>
          </div>
        </ModalShell>
      ) : null}

      <CorrectDocumentNumberModal
        open={correctOpen}
        row={{
          documentNumber: docNumber,
          documentType,
          documentDate,
        }}
        documentCode={documentCode}
        busy={correctBusy}
        error={correctError}
        onClose={() => {
          if (correctBusy) return;
          setCorrectOpen(false);
          setCorrectError('');
        }}
        onSubmit={async ({ documentNumber, remark }) => {
          setCorrectBusy(true);
          setCorrectError('');
          try {
            await onCorrectDocumentNumber?.({ documentNumber, remark });
            setCorrectOpen(false);
          } catch (err) {
            setCorrectError(err?.message || 'Could not correct document number');
          } finally {
            setCorrectBusy(false);
          }
        }}
      />
    </div>
  );
}
