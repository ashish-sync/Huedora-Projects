import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useFocusTrap from '../../components/ui/useFocusTrap.js';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { api, apiFetch } from '../../shared/api.js';
import { MODULE } from '../../shared/labels.js';
import { useAuth } from '../../shared/auth.jsx';
import { formatDate } from '../../shared/dateFormat.js';
import DocxNativePreview from '../../components/DocxNativePreview.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import Button from '../../components/ui/Button.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import FilePicker from '../../components/ui/FilePicker.jsx';
import FormShell from '../../components/ui/FormShell.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';
import { DOCUMENT_TYPES, documentTypeLabel as typeLabel } from './documentTypes.js';

const ZOOM_STEPS = [0.4, 0.55, 0.7, 0.85, 1, 1.15, 1.3];

/** Soft A4 body capacity; leaves room for header and signature footer on every page. */
const PAGE_MAX_LINES = 24;
const PAGE_LINE_WIDTH = 72;

/** Chrome/Edge embedded PDF viewer — fit page width inside the iframe. */
function pdfIframeSrc(blobUrl) {
  if (!blobUrl) return '';
  if (blobUrl.includes('#')) return blobUrl;
  // Fit whole page (landscape certificates) instead of FitH, which crops/stacks oddly
  // in the tall Document Template preview pane.
  return `${blobUrl}#toolbar=0&navpanes=0&view=Fit`;
}

function signingLabel(s) {
  return s === 'NON_SIGNING' ? 'Non-signing' : 'Signing';
}

const TEMPLATE_COLUMNS = [
  {
    key: 'name',
    label: 'Name',
    width: '40%',
    render: (t) => (
      <CellText strong sub={t.originalFileName}>
        {t.name}
      </CellText>
    ),
  },
  {
    key: 'type',
    label: 'Document Type',
    render: (t) => <CellText>{typeLabel(t.documentType || t.agreementType)}</CellText>,
  },
  { key: 'signing', label: 'Signing', render: (t) => <CellText>{signingLabel(t.signingType)}</CellText> },
  {
    key: 'fields',
    label: 'Fields',
    render: ({ placeholders = [], repeatableTables = [] }) => {
      if (!placeholders.length && !repeatableTables.length) return '-';
      const lines = repeatableTables.reduce((n, tbl) => n + (tbl.columns?.length || 0), 0);
      return (
        <CellStatus tone="ok">
          {placeholders.length}
          {repeatableTables.length ? ` + ${lines} line` : ''}
        </CellStatus>
      );
    },
  },
];

/** Wrap a long word that exceeds the line width. */
function chunkWord(word, width) {
  if (word.length <= width) return [word];
  const parts = [];
  for (let i = 0; i < word.length; i += width) parts.push(word.slice(i, i + width));
  return parts;
}

/**
 * Break text into page bodies that always leave space for the signature footer.
 * Long paragraphs are soft-wrapped and can split across pages.
 */
function paginateDocument(text, maxLines = PAGE_MAX_LINES, lineWidth = PAGE_LINE_WIDTH) {
  const clean = String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, '  ')
    .trim();
  if (!clean) return ['(Empty document body)'];

  const lines = [];
  for (const paragraph of clean.split('\n')) {
    const trimmed = paragraph.trimEnd();
    if (!trimmed.trim()) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/).filter(Boolean);
    let current = '';
    for (const word of words) {
      for (const piece of chunkWord(word, lineWidth)) {
        const next = current ? `${current} ${piece}` : piece;
        if (next.length <= lineWidth) {
          current = next;
        } else {
          if (current) lines.push(current);
          current = piece;
        }
      }
    }
    if (current) lines.push(current);
  }

  if (!lines.length) return ['(Empty document body)'];

  const pages = [];
  for (let i = 0; i < lines.length; i += maxLines) {
    const slice = lines.slice(i, i + maxLines);
    // Drop trailing blank lines on a page (keeps footer visually tight)
    while (slice.length > 1 && !String(slice[slice.length - 1]).trim()) slice.pop();
    pages.push(slice.join('\n'));
  }

  return pages.length ? pages : ['(Empty document body)'];
}

function SignatureFooterPreview({ signingType, defaultSenderSignature }) {
  const nonSigning = signingType === 'NON_SIGNING';
  const sampleDate = formatDate(new Date());
  const sender = defaultSenderSignature;
  const senderIsImage =
    sender &&
    (sender.signatureType === 'DRAWN' ||
      sender.signatureType === 'UPLOADED' ||
      (typeof sender.signatureData === 'string' && sender.signatureData.startsWith('data:image')));

  return (
    <div className="esign-page-footer dm-sheet-footer">
      <div className="esign-party-sig">
        <div className="esign-party-sig-label">Sender / Owner</div>
        {sender ? (
          <div className="esign-sig-pad esign-sig-pad-sm">
            {senderIsImage ? (
              <img src={sender.signatureData} alt="" />
            ) : (
              <div className="esign-sig-sample">{sender.signatureData || sender.name}</div>
            )}
          </div>
        ) : (
          <div className="esign-sig-sample">Sender</div>
        )}
        <div className="muted mono-sm">{sender?.name || 'Default sender mark'}</div>
      </div>
      <div className="esign-party-sig">
        <div className="esign-party-sig-label">{nonSigning ? 'Receiver / Acknowledge' : 'Receiver'}</div>
        <div className="esign-sig-sample">{nonSigning ? 'Acknowledge' : 'Receiver'}</div>
        <div className="esign-sig-date">Date: {sampleDate}</div>
      </div>
    </div>
  );
}

function TemplatePreviewModal({ template, onClose }) {
  const useNativeDocx = Boolean(template?.storageKey || template?.sourceType === 'DOCX');
  const pages = useMemo(
    () => (useNativeDocx ? [] : paginateDocument(template?.bodyHtml || '')),
    [template?.bodyHtml, useNativeDocx]
  );
  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [overview, setOverview] = useState(false);
  const [printPdfUrl, setPrintPdfUrl] = useState('');
  const panelRef = useRef(null);
  useFocusTrap(panelRef, true, { preferField: false });
  const [printPdfBusy, setPrintPdfBusy] = useState(false);
  const [printPdfEngine, setPrintPdfEngine] = useState('');
  const [printPdfError, setPrintPdfError] = useState('');


  useEffect(() => {
    setPageIndex(0);
    setZoom(1);
    setOverview(false);
  }, [template?._id]);

  useEffect(() => {
    if (!useNativeDocx || !template?._id) {
      setPrintPdfUrl('');
      setPrintPdfEngine('');
      setPrintPdfError('');
      return undefined;
    }
    let cancelled = false;
    let objectUrl = '';
    setPrintPdfUrl('');
    setPrintPdfEngine('');
    setPrintPdfError('');
    setPrintPdfBusy(true);
    (async () => {
      try {
        const res = await apiFetch(`/templates/${template._id}/print-preview.pdf`);
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message || `PDF preview failed (${res.status})`);
        }
        const engine = res.headers.get('X-PDF-Engine') || '';
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setPrintPdfEngine(engine);
        setPrintPdfUrl(objectUrl);
      } catch (err) {
        if (!cancelled) setPrintPdfError(err.message || 'Could not create Word PDF preview');
      } finally {
        if (!cancelled) setPrintPdfBusy(false);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [template?._id, useNativeDocx]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (!useNativeDocx && !overview) {
        if (e.key === 'ArrowRight') setPageIndex((p) => Math.min(pages.length - 1, p + 1));
        if (e.key === 'ArrowLeft') setPageIndex((p) => Math.max(0, p - 1));
      }
      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        setZoom((z) => {
          const i = ZOOM_STEPS.findIndex((s) => s >= z - 0.001);
          return ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, (i < 0 ? 0 : i) + 1)] || z;
        });
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setZoom((z) => {
          const i = ZOOM_STEPS.findIndex((s) => s >= z - 0.001);
          return ZOOM_STEPS[Math.max(0, (i < 0 ? 0 : i) - 1)] || z;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, pages.length, overview, useNativeDocx]);

  if (!template) return null;

  const total = pages.length;
  const zoomPct = Math.round(zoom * 100);
  const zoomIn = () => {
    setOverview(false);
    setZoom((z) => {
      const i = ZOOM_STEPS.findIndex((s) => s > z + 0.001);
      return i === -1 ? ZOOM_STEPS[ZOOM_STEPS.length - 1] : ZOOM_STEPS[i];
    });
  };
  const zoomOut = () => {
    setZoom((z) => {
      const rev = [...ZOOM_STEPS].reverse();
      const found = rev.find((s) => s < z - 0.001);
      return found ?? ZOOM_STEPS[0];
    });
  };
  const showAllPages = () => {
    setOverview(true);
    setZoom(Math.min(0.55, 0.85 / Math.max(1, Math.sqrt(Math.max(total, 3)))));
  };

  const showSigningFooter = template.signingType === 'SIGNING';

  const renderSheet = (text, index) => (
    <div
      key={index}
      className="dm-sheet-scale-wrap"
      style={{
        width: `min(100%, ${720 * zoom}px)`,
        height: `${920 * zoom}px`,
        marginBottom: overview ? 14 : 0,
      }}
    >
      <article
        className="dm-sheet dm-sheet-signed"
        aria-label={`Page ${index + 1}`}
        style={{
          transform: `scale(${zoom})`,
          transformOrigin: 'top left',
        }}
      >
        <div className="dm-sheet-main">
          <div className="dm-sheet-top">
            <span>{template.name}</span>
            <span>
              Page {index + 1} / {total}
            </span>
          </div>
          <p className="dm-sheet-banner muted">
            {showSigningFooter
              ? 'Preview as sent · Signature footer on every page'
              : 'Preview as sent · Non-signing document'}
          </p>
          <div className="dm-sheet-rule" />
          <pre className="dm-sheet-body">{text}</pre>
        </div>
        {showSigningFooter && (
          <SignatureFooterPreview
            signingType={template.signingType}
            defaultSenderSignature={template.defaultSenderSignature}
          />
        )}
      </article>
    </div>
  );

  return createPortal(
    <div className="dm-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`dm-modal${useNativeDocx && printPdfUrl ? ' dm-modal-pdf' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={`Preview ${template.name}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="dm-modal-head">
          <div>
            <p className="eyebrow" style={{ margin: 0 }}>
              {useNativeDocx ? 'Word document preview' : 'Customer-facing preview'}
            </p>
            <h2>{template.name}</h2>
            <p className="muted" style={{ margin: 'var(--space-1) 0 0' }}>
              {typeLabel(template.documentType || template.agreementType)} ·{' '}
              {signingLabel(template.signingType)}
              {useNativeDocx
                ? printPdfUrl
                  ? printPdfEngine === 'msword' || printPdfEngine === 'cached'
                    ? ' · Microsoft Word PDF (Save as PDF)'
                    : printPdfEngine === 'libreoffice'
                      ? ' · LibreOffice PDF'
                      : ' · Word-faithful PDF'
                  : printPdfBusy
                    ? ' · Creating Word PDF…'
                    : printPdfError
                      ? ` · ${printPdfError}`
                      : ` · Approximate HTML preview · ${zoomPct}%`
                : !overview
                  ? ` · Page ${pageIndex + 1} of ${total} · ${zoomPct}%`
                  : ` · All ${total} page${total === 1 ? '' : 's'} · ${zoomPct}%`}
            </p>
          </div>
          <div className="dm-modal-actions">
            <div className="dm-zoom-group" role="group" aria-label="Zoom">
              <button
                type="button"
                className="btn secondary btn-compact"
                onClick={zoomOut}
                title="Zoom out (−)"
                disabled={zoom <= ZOOM_STEPS[0]}
              >
                −
              </button>
              <span className="dm-zoom-label">{zoomPct}%</span>
              <button
                type="button"
                className="btn secondary btn-compact"
                onClick={zoomIn}
                title="Zoom in (+)"
                disabled={zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
              >
                +
              </button>
              <button
                type="button"
                className="btn secondary btn-compact"
                onClick={() => {
                  setOverview(false);
                  setZoom(1);
                }}
                title="Reset to 100%"
              >
                100%
              </button>
              {!useNativeDocx && (
                <button
                  type="button"
                  className={`btn secondary btn-compact ${overview ? 'is-selected' : ''}`}
                  onClick={showAllPages}
                  title="Zoom out to see the full document"
                >
                  Fit all
                </button>
              )}
            </div>
            {!useNativeDocx && !overview && (
              <>
                <button
                  type="button"
                  className="btn secondary btn-compact"
                  disabled={pageIndex <= 0}
                  onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  Prev
                </button>
                <button
                  type="button"
                  className="btn secondary btn-compact"
                  disabled={pageIndex >= total - 1}
                  onClick={() => setPageIndex((p) => Math.min(total - 1, p + 1))}
                >
                  Next
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </>
            )}
            <button type="button" className="btn secondary btn-compact" onClick={onClose}>
              Close
            </button>
          </div>
        </header>

        <div
          className={`dm-modal-stage${overview ? ' is-overview' : ''}${useNativeDocx && printPdfUrl ? ' dm-modal-stage-pdf' : ''}`}
          onWheel={(e) => {
            if (!e.ctrlKey && !e.metaKey) return;
            e.preventDefault();
            if (e.deltaY < 0) zoomIn();
            else zoomOut();
          }}
        >
          {useNativeDocx ? (
            printPdfUrl ? (
              <iframe
                title="Word PDF preview"
                className="dm-pdf-preview-frame"
                src={pdfIframeSrc(printPdfUrl)}
              />
            ) : printPdfBusy ? (
              <div className="dm-preview-placeholder">
                <p className="muted">Creating Word-faithful PDF preview (same as Save as PDF)…</p>
              </div>
            ) : (
              <div className="dm-preview-fallback">
                <p className="muted dm-preview-fallback-note">
                  Microsoft Word / LibreOffice was not available, so this is a browser approximation.
                  Install Word on this computer for a matching layout.
                </p>
                <div
                  className="dm-zoom-canvas dm-native-zoom"
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                >
                  <DocxNativePreview templateId={template._id} />
                </div>
              </div>
            )
          ) : (
            <div className="dm-zoom-canvas">
              {overview
                ? pages.map((text, i) => renderSheet(text, i))
                : renderSheet(pages[pageIndex] || '', pageIndex)}
            </div>
          )}

          {!useNativeDocx && !overview && total > 1 && (
            <div className="dm-page-dots" aria-hidden="true">
              {pages.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  className={`dm-page-dot ${i === pageIndex ? 'is-active' : ''}`}
                  onClick={() => setPageIndex(i)}
                  title={`Page ${i + 1}`}
                />
              ))}
            </div>
          )}
        </div>

        {(template.placeholders || []).length > 0 && (
          <footer className="dm-modal-fields">
            <strong>Merge fields</strong>
            <div className="dm-upload-fields">
              {(template.placeholders || []).map((p) => (
                <span key={`${p.key}-${p.occurrence || 0}`} className="badge">
                  {p.label}
                </span>
              ))}
            </div>
          </footer>
        )}
        {(template.repeatableTables || []).length > 0 && (
          <footer className="dm-modal-fields">
            <strong>Repeatable line tables</strong>
            <p className="muted" style={{ margin: 'var(--space-2) 0 0' }}>
              {(template.repeatableTables || [])
                .map(
                  (t) =>
                    `${(t.columns || []).length} column${(t.columns || []).length === 1 ? '' : 's'} (prototype row)`
                )
                .join(' · ')}
            </p>
            <div className="dm-upload-fields">
              {(template.repeatableTables || []).flatMap((t) =>
                (t.columns || []).map((p) => (
                  <span key={`${t.id}-${p.key}`} className="badge tone-ok">
                    {p.label}
                  </span>
                ))
              )}
            </div>
          </footer>
        )}
      </div>
    </div>,
    document.body
  );
}

export default function DocumentMasterPage({ embedded = false } = {}) {
  const { can, canDelete: canDeleteFn, isSuperAdmin } = useAuth();
  const canWrite = can('masters:people:write');
  const canDelete = typeof canDeleteFn === 'function' ? canDeleteFn() : Boolean(isSuperAdmin?.());
  const [uploadOpen, setUploadOpen] = useState(false);
  // The template being edited; null while uploading a new one.
  const [editing, setEditing] = useState(null);
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [name, setName] = useState('');
  const [documentType, setDocumentType] = useState('LEASE');
  const [signingType, setSigningType] = useState('SIGNING');
  const [defaultSignatureId, setDefaultSignatureId] = useState('');
  const [masterSignatures, setMasterSignatures] = useState([]);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [analyzeBusy, setAnalyzeBusy] = useState(false);
  const [uploadPreviewText, setUploadPreviewText] = useState('');
  const [uploadPlaceholders, setUploadPlaceholders] = useState([]);
  const [uploadRepeatableTables, setUploadRepeatableTables] = useState([]);
  const [uploadPdfUrl, setUploadPdfUrl] = useState('');
  const [uploadPdfBusy, setUploadPdfBusy] = useState(false);
  const [uploadPdfEngine, setUploadPdfEngine] = useState('');
  const [uploadPdfError, setUploadPdfError] = useState('');

  const load = () => {
    const params = new URLSearchParams({ limit: '100', all: 'true' });
    if (q) params.set('q', q);
    return api(`/templates?${params}`)
      .then((r) => {
        setRows(r.data);
      })
      .catch((e) => setError(e.message));
  };

  const loadSignatures = () =>
    api('/signatures?limit=100')
      .then((r) => setMasterSignatures(r.data || []))
      .catch(() => setMasterSignatures([]));

  useEffect(() => {
    load();
    loadSignatures();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = rows.find((t) => t._id === selectedId) || null;
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const deleteTemplate = (id, templateName) => {
    if (!canDelete) return;
    setDeleteConfirmTarget({ id, name: templateName || 'this template' });
  };

  const handleConfirmDeleteTemplate = async (deletionReason) => {
    if (!deleteConfirmTarget || !canDelete) return;
    const { id } = deleteConfirmTarget;
    setDeleteBusy(true);
    setError('');
    try {
      // POST /delete — DELETE is blocked or missing on some deployed hosts.
      await api(`/templates/${id}/delete`, {
        method: 'POST',
        body: deletionReasonBody(deletionReason),
      });
      if (selectedId === id) {
        setSelectedId(null);
        setPreviewOpen(false);
      }
      setDeleteConfirmTarget(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteBusy(false);
    }
  };

  const openPreview = (id) => {
    setSelectedId(id);
    setPreviewOpen(true);
  };

  const resetUploadForm = () => {
    setEditing(null);
    setFile(null);
    setName('');
    setDocumentType('LEASE');
    setSigningType('SIGNING');
    setDefaultSignatureId('');
    setUploadPreviewText('');
    setUploadPlaceholders([]);
    setUploadRepeatableTables([]);
    setUploadPdfUrl('');
    setUploadPdfEngine('');
    setUploadPdfError('');
  };

  const onPickFile = async (picked) => {
    setError('');
    setFile(picked);
    setUploadPreviewText('');
    setUploadPlaceholders([]);
    setUploadRepeatableTables([]);
    if (!picked) return;

    const ext = picked.name.split('.').pop()?.toLowerCase();
    if (ext !== 'docx') {
      setError('Please choose a Word (.docx) file only.');
      setFile(null);
      return;
    }

    if (!name.trim()) {
      setName(picked.name.replace(/\.[^.]+$/, ''));
    }

    setAnalyzeBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', picked);
      const { data } = await api('/templates/analyze', { method: 'POST', body: fd });
      setUploadPreviewText(data.plain || '');
      setUploadPlaceholders(data.placeholders || []);
      setUploadRepeatableTables(data.repeatableTables || []);
    } catch (err) {
      setError(err.message || 'Could not read this Word file.');
      setFile(null);
      setUploadPreviewText('');
      setUploadPlaceholders([]);
      setUploadRepeatableTables([]);
    } finally {
      setAnalyzeBusy(false);
    }
  };

  useEffect(() => {
    if (!file) {
      setUploadPdfUrl('');
      setUploadPdfEngine('');
      setUploadPdfError('');
      return undefined;
    }
    let cancelled = false;
    let objectUrl = '';
    setUploadPdfUrl('');
    setUploadPdfEngine('');
    setUploadPdfError('');
    setUploadPdfBusy(true);
    (async () => {
      try {
        const fd = new FormData();
        fd.append('file', file);
        const res = await apiFetch('/templates/render-pdf', { method: 'POST', body: fd });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message || `PDF preview failed (${res.status})`);
        }
        const engine = res.headers.get('X-PDF-Engine') || '';
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setUploadPdfEngine(engine);
        setUploadPdfUrl(objectUrl);
      } catch (err) {
        if (!cancelled) setUploadPdfError(err.message || 'Could not render Word PDF preview');
      } finally {
        if (!cancelled) setUploadPdfBusy(false);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const uploadWord = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Enter the template name.');
      return;
    }
    if (!file && !editing) {
      setError('Choose a Word (.docx) file to upload.');
      return;
    }
    if (file && !uploadPreviewText) {
      setError('Wait for the document preview to finish loading.');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      if (file) fd.append('file', file);
      fd.append('name', name.trim());
      fd.append('documentType', documentType);
      fd.append('signingType', signingType);
      fd.append('defaultSenderSignatureId', defaultSignatureId);
      const { data } = editing
        ? await api(`/templates/${editing._id}`, { method: 'PATCH', body: fd })
        : await api('/templates/upload', { method: 'POST', body: fd });
      resetUploadForm();
      setUploadOpen(false);
      setSelectedId(data._id);
      setPreviewOpen(true);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const closeUpload = () => {
    if (busy || analyzeBusy) return;
    resetUploadForm();
    setUploadOpen(false);
    setError('');
  };

  const openUpload = () => {
    setError('');
    resetUploadForm();
    setUploadOpen(true);
  };

  const openEdit = (template) => {
    openUpload();
    setEditing(template);
    setName(template.name || '');
    setDocumentType(template.documentType || template.agreementType || 'LEASE');
    setSigningType(template.signingType === 'NON_SIGNING' ? 'NON_SIGNING' : 'SIGNING');
    setDefaultSignatureId(template.defaultSenderSignatureId || '');
  };

  const savedSignatureId = editing?.defaultSenderSignatureId;
  const savedSignatureHidden = savedSignatureId && !masterSignatures.some((s) => s._id === savedSignatureId);

  return (
    <div className={embedded ? 'page-shell esign-shell esign-shell--embedded' : 'page-shell esign-shell'}>
      {!embedded ? (
      <div className="esign-top">
        <div>
          <p className="eyebrow">
            <Link to="/">{MODULE.HOME}</Link>
            <span className="crumb-sep" aria-hidden="true">
              /
            </span>
            <Link to="/document-one">{MODULE.DOCUMENT_HUB}</Link>
            <span className="crumb-sep" aria-hidden="true">
              /
            </span>
            <span>{MODULE.DOCUMENT_MASTER}</span>
          </p>
          <h1>{MODULE.DOCUMENT_MASTER}</h1>
          <p className="muted esign-sub">
            Click a template to preview pages as the recipient will see them.
          </p>
        </div>
        <div className="row" style={{ gap: 'var(--space-2)', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Link className="btn secondary" to="/document-one/new">
            Send a document
          </Link>
        </div>
      </div>
      ) : null}

      {error && !uploadOpen ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}

        <div className="master-layout master-layout-list">
          <div className="card">
            <MasterFilterShell
              actions={
                <>
                  <Button type="button" variant="secondary" size="compact" onClick={load}>
                    Refresh
                  </Button>
                  {canWrite ? (
                    <Button type="button" size="compact" onClick={openUpload}>
                      Upload new template
                    </Button>
                  ) : null}
                </>
              }
            >
              <MasterSearchField
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && load()}
                placeholder="Search templates…"
                aria-label="Search templates"
              />
            </MasterFilterShell>
            <DataTable
              label="Document templates"
              columns={TEMPLATE_COLUMNS}
              rows={rows}
              rowName={(t) => t.name || 'template'}
              onRowClick={(t) => openPreview(t._id)}
              isCurrent={(t) => selectedId === t._id && previewOpen}
              actionsMenu
              actions={
                canWrite || canDelete
                  ? (t) => [
                      canWrite && { label: 'Edit', icon: Pencil, onClick: () => openEdit(t) },
                      canDelete && { label: 'Delete', icon: Trash2, danger: true, onClick: () => deleteTemplate(t._id, t.name) },
                    ]
                  : undefined
              }
              empty={{ title: 'No templates yet', description: 'Upload a Word file to get started.' }}
            />
          </div>

          <div className="master-side">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Preview</h3>
              <p className="muted" style={{ marginTop: 0 }}>
                Select a document to preview A4 pages with Sender (left) and Receiver (right) signature areas.
              </p>
            </div>
          </div>
        </div>

      {canWrite ? (
        <FormShell
          variant="wide-drawer"
          open={uploadOpen}
          onClose={closeUpload}
          title={editing ? editing.name : 'Upload Word template'}
          kicker={editing ? 'Edit Document Template' : 'New Document Template'}
          closeDisabled={busy || analyzeBusy}
          asForm
          formProps={{ onSubmit: uploadWord, className: 'dm-upload-card' }}
          bodyClassName="dm-upload-shell-body"
          footer={(
            <>
              <Button type="button" variant="secondary" size="compact" disabled={busy || analyzeBusy} onClick={closeUpload}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="compact"
                disabled={busy || analyzeBusy || (!uploadPreviewText && !(editing && !file))}
                loading={busy}
              >
                {analyzeBusy ? 'Reading…' : editing ? 'Save changes' : 'Upload'}
              </Button>
            </>
          )}
        >
          {error && uploadOpen ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          <p className="muted" style={{ marginTop: 0 }}>
            Word files only (.docx). Placeholders like <code>[name]</code>, <code>[number]</code>,{' '}
            and <code>[alphanumeric]</code> are collected into the send form.{' '}
            <a href="/samples/Lease_Placeholder_Sample.docx" download>
              Download sample
            </a>
            {editing ? (
              <>
                <br />
                Changes apply to documents created from now on. Documents already created stay as they are.
              </>
            ) : null}
          </p>

          <div className="dm-upload-layout dm-upload-layout--drawer">
            <div className="dm-upload-fields-col">
              <div className="field">
                <label htmlFor="dm-file">{editing ? 'Replace Word document (.docx)' : 'Word document (.docx) *'}</label>
                <FilePicker
                  id="dm-file"
                  accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  key={editing?._id || 'new'}
                  required={!editing}
                  onChange={(e) => onPickFile(e.target.files?.[0] || null)}
                />
                {editing && !file ? (
                  <span className="muted">
                    {editing.originalFileName ? `Current file: ${editing.originalFileName}. ` : ''}
                    Leave empty to keep it.
                  </span>
                ) : null}
                {file && analyzeBusy ? (
                  <span className="muted" style={{ fontSize: 'var(--text-body-size)' }}>
                    Reading preview…
                  </span>
                ) : null}
              </div>

              <div className="field">
                <label htmlFor="dm-doc-type">Document type *</label>
                <AdaptiveSelect
                  id="dm-doc-type"
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value)}
                  required
                >
                  {DOCUMENT_TYPES.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </AdaptiveSelect>
              </div>

              <div className="field">
                <label htmlFor="dm-signing">Signing *</label>
                <AdaptiveSelect
                  id="dm-signing"
                  value={signingType}
                  onChange={(e) => setSigningType(e.target.value)}
                  required
                >
                  <option value="SIGNING">Signing</option>
                  <option value="NON_SIGNING">Non-signing</option>
                </AdaptiveSelect>
              </div>

              <div className="field">
                <label htmlFor="dm-default-sig">Default sender signature</label>
                <AdaptiveSelect
                  id="dm-default-sig"
                  value={defaultSignatureId}
                  onChange={(e) => setDefaultSignatureId(e.target.value)}
                >
                  <option value="">None (choose when signing)</option>
                  {savedSignatureHidden ? (
                    <option value={savedSignatureId}>{editing.defaultSenderSignature?.name || 'Current signature'}</option>
                  ) : null}
                  {masterSignatures.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.roleLabel}: {s.name}
                    </option>
                  ))}
                </AdaptiveSelect>
                <span className="muted" style={{ fontSize: 'var(--text-body-sm-size)' }}>
                  Used as the owner/sender mark for this template (left side).{' '}
                  <Link to="/master-one?scope=document&entity=signatures">Manage signatures</Link>
                </span>
              </div>

              <div className="field">
                <label htmlFor="dm-name">Name of the template *</label>
                <input
                  id="dm-name"
                  className="field-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  placeholder="e.g. Equipment lease – custodian"
                />
              </div>

              {uploadPlaceholders.length > 0 && (
                <div className="field">
                  <label>Detected fields</label>
                  <div className="dm-upload-fields">
                    {uploadPlaceholders.map((p) => (
                      <span key={`${p.key}-${p.occurrence || 0}`} className="badge tone-ok">
                        {p.label} ({p.type})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {uploadRepeatableTables.length > 0 && (
                <div className="field">
                  <label>Repeatable line table detected</label>
                  <p className="muted" style={{ margin: '0 0 var(--space-2)' }}>
                    {uploadRepeatableTables
                      .map(
                        (t) =>
                          `${(t.columns || []).length} column${(t.columns || []).length === 1 ? '' : 's'} from the prototype item row`
                      )
                      .join(' · ')}
                    . Users can add rows when filling this template.
                  </p>
                  <div className="dm-upload-fields">
                    {uploadRepeatableTables.flatMap((t) =>
                      (t.columns || []).map((p) => (
                        <span key={`${t.id}-${p.key}`} className="badge">
                          {p.label}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <aside className="dm-upload-preview-card">
              <div className="dm-preview-head">
                <h3>Document preview</h3>
                <p className="muted">
                  {uploadPdfUrl
                    ? uploadPdfEngine === 'msword'
                      ? 'Microsoft Word PDF: same layout as Save as PDF in Word.'
                      : uploadPdfEngine === 'libreoffice'
                        ? 'LibreOffice PDF: converted directly from your Word file.'
                        : 'PDF converted directly from your Word file.'
                    : uploadPdfBusy
                      ? 'Creating Word-faithful PDF preview…'
                      : uploadPdfError ||
                        (editing ? 'Choose a new Word file to preview it here.' : 'Choose a Word file to preview the PDF layout.')}
                </p>
              </div>
              <div className="dm-preview-body">
                {uploadPdfUrl ? (
                  <iframe
                    title="Upload Word PDF preview"
                    className="dm-pdf-preview-frame"
                    src={pdfIframeSrc(uploadPdfUrl)}
                  />
                ) : uploadPdfBusy ? (
                  <div className="dm-preview-placeholder">
                    <p className="muted">Rendering PDF preview…</p>
                  </div>
                ) : uploadPdfError ? (
                  <div className="dm-preview-fallback">
                    <DocxNativePreview file={file} />
                  </div>
                ) : (
                  <div className="dm-preview-placeholder">
                    <p className="muted">
                      {editing ? 'Click the template in the list to see the current file.' : 'Select a .docx file to preview.'}
                    </p>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </FormShell>
      ) : null}

      {previewOpen && selected && (
        <TemplatePreviewModal template={selected} onClose={() => setPreviewOpen(false)} />
      )}

      <DeleteConfirmDialog
        open={Boolean(deleteConfirmTarget)}
        title="Delete Document Template"
        message={`Delete "${deleteConfirmTarget?.name}"? It will be removed from Document Templates.`}
        confirmLabel={deleteBusy ? 'Deleting…' : 'Delete template'}
        confirmVariant="danger"
        loading={deleteBusy}
        onConfirm={handleConfirmDeleteTemplate}
        onCancel={() => {
          if (!deleteBusy) setDeleteConfirmTarget(null);
        }}
      />
    </div>
  );
}

