import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { api } from '../../shared/api.js';
import { useAuth } from '../../shared/auth.jsx';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import QieIndicatorMark from './QieIndicatorMark.jsx';
import { formatDateTime } from '../../shared/dateFormat.js';
import CloseButton from '../../components/ui/CloseButton.jsx';
import useFocusTrap from '../../components/ui/useFocusTrap.js';

const HR_ACTIONS = [
  { id: 'approve', label: 'Approve', variant: 'primary' },
  { id: 'hold', label: 'Hold', variant: 'secondary' },
  { id: 'reject', label: 'Reject', variant: 'danger' },
  { id: 'escalate', label: 'Escalate', variant: 'secondary' },
];

const ASSESSMENT_COPY = {
  low_risk: {
    label: 'Looks clear',
    summary: 'No major concerns. Confirm the details, then record your decision.',
  },
  review_required: {
    label: 'Needs a quick check',
    summary: 'Please confirm identity and certificate details before deciding.',
  },
  high_risk: {
    label: 'High concern',
    summary: 'Serious issues were flagged. Review carefully before deciding.',
  },
  verified: {
    label: 'Independently verified',
    summary: 'This certificate was confirmed through an authoritative source.',
  },
};

const FINDING_TITLES = {
  VISUAL_WATERMARK_SPARKLE: 'Possible visual watermark',
  AI_PROVIDER_METADATA: 'AI tool mentioned in file metadata',
  AI_TOOL_WATERMARK_SPARKLE: 'Possible visual watermark',
  AI_TOOL_WATERMARK_TEXT: 'AI-related file marker',
  C2PA_MANIFEST_PRESENT: 'Provenance data present (not verified)',
  IMAGE_EDITOR_TRACE: 'Possible image-editor trace',
  COMPRESSION_INCONSISTENCY: 'Possible image edit signs',
  MARGIN_BACKGROUND_INCONSISTENCY: 'Uneven margins or background',
  SUSPICIOUS_VERIFICATION_URL: 'Verification link to confirm',
  LOW_RESOLUTION: 'Low-resolution image',
  FILE_TOO_SMALL: 'File appears unusually small',
  FILE_MISSING: 'Stored file could not be analysed',
  UNEXPECTED_EXT: 'Unexpected file type',
  OCR_TEXT_UNAVAILABLE: 'Certificate text could not be read',
  OCR_CORRUPTED_OR_BINARY: 'File content could not be read',
  LOW_CONFIDENCE_QUALIFICATION: 'Qualification text is unclear',
  LOW_CONFIDENCE_INSTITUTION: 'Institution text is unclear',
  AWARD_YEAR_FROM_CAPTURE_DATE: 'Award year may be a photo date',
  CANDIDATE_NAME_NOT_EXTRACTED: 'Candidate name could not be read',
  CORE_FIELDS_MISSING: 'Key certificate fields are missing',
  DEEP_FORENSICS_SKIPPED: null,
  RASTERIZATION_UNAVAILABLE: null,
  VISUAL_PIPELINE_ERROR: null,
};

const IDENTITY_LABELS = {
  matched: { label: 'Matched', tone: 'green' },
  mismatch: { label: 'Mismatch', tone: 'red' },
  inconclusive: { label: 'Needs review', tone: 'amber' },
  extracted_only: { label: 'Needs review', tone: 'amber' },
};

const AUTH_LABELS = {
  clear: { label: 'Clear', tone: 'green' },
  review: { label: 'Check needed', tone: 'amber' },
  concerns: { label: 'Concerns', tone: 'red' },
};

const AUTHORITATIVE_LABELS = {
  not_checked: { label: 'Not checked', tone: 'amber' },
  verified: { label: 'Verified', tone: 'green' },
  failed: { label: 'Failed', tone: 'red' },
};

const STATUS_LABELS = {
  queued: 'Queued',
  processing: 'Analysing…',
  hr_review: 'Awaiting decision',
  verified: 'Approved',
  rejected: 'Rejected',
  discrepancy: 'Discrepancy',
  held: 'On hold',
  escalated: 'Escalated',
  failed: 'Failed',
};

function humanizeKey(value = '') {
  return String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function isReadableText(value = '') {
  const text = String(value || '').trim();
  if (!text) return false;
  if (text.length < 2) return false;
  if (/JFIF|Exif|PNG|IHDR|\\x[0-9a-f]{2}/i.test(text)) return false;
  const letters = (text.match(/[A-Za-z0-9]/g) || []).length;
  return letters / text.length >= 0.55;
}

function displayValue(value, fallback = '') {
  const text = String(value || '').trim();
  if (!text) return fallback;
  if (!isReadableText(text)) return fallback;
  return text;
}

function Field({ label, value }) {
  return (
    <div className="qie-report-field">
      <span className="qie-report-field__label">{label}</span>
      <span className="qie-report-field__value">{value}</span>
    </div>
  );
}

function StatusPill({ tone = 'neutral', children }) {
  return <span className={`qie-status-pill qie-status-pill--${tone}`}>{children}</span>;
}

function CheckRow({ label, tone, status, remark = '', detail = '' }) {
  const [infoOpen, setInfoOpen] = useState(false);
  const panelId = useId();
  const shortRemark = String(remark || '').trim();
  const fullDetail = String(detail || remark || '').trim();
  const hasInfo = Boolean(fullDetail);

  return (
    <div className={`qie-check-row${shortRemark ? ' has-remark' : ''}${infoOpen ? ' is-info-open' : ''}`}>
      <div className="qie-check-row__top">
        <span className="qie-check-row__label">{label}</span>
        <div className="qie-check-row__status">
          <StatusPill tone={tone}>{status}</StatusPill>
        </div>
      </div>
      <div className="qie-check-row__meta">
        <p className="qie-check-row__remark">
          {shortRemark || 'No additional remark'}
        </p>
        {hasInfo ? (
          <button
            type="button"
            className={`qie-check-row__info${infoOpen ? ' is-open' : ''}`}
            aria-label={`${label} details`}
            aria-expanded={infoOpen}
            aria-controls={panelId}
            title="Read full message"
            onClick={() => setInfoOpen((open) => !open)}
          >
            i
          </button>
        ) : null}
      </div>
      {infoOpen && hasInfo ? (
        <p id={panelId} className="qie-check-row__detail" role="note">
          {fullDetail}
        </p>
      ) : null}
    </div>
  );
}

function outcomeTone(assessmentKey, decisionTone) {
  if (decisionTone === 'green' || decisionTone === 'red') return decisionTone;
  if (assessmentKey === 'low_risk' || assessmentKey === 'verified') return 'green';
  if (assessmentKey === 'high_risk') return 'red';
  if (assessmentKey === 'review_required') return 'amber';
  return 'neutral';
}

function resolveOutcomeCopy(report, assessment, hrDecision, workflowLabel) {
  const action = String(report?.hrDecision?.action || '').toLowerCase();
  const status = String(report?.status || '').toLowerCase();
  if (action === 'approve' || status === 'verified') {
    return {
      eyebrow: workflowLabel,
      title: 'Approved',
      summary: report?.hrDecision?.notes
        ? report.hrDecision.notes
        : 'This certificate has been accepted.',
      tone: 'green',
    };
  }
  if (action === 'reject' || status === 'rejected') {
    return {
      eyebrow: workflowLabel,
      title: 'Rejected',
      summary: report?.hrDecision?.notes
        ? report.hrDecision.notes
        : 'This certificate has been rejected.',
      tone: 'red',
    };
  }
  if (action === 'hold' || status === 'held') {
    return {
      eyebrow: workflowLabel,
      title: 'On hold',
      summary: assessment.summary,
      tone: 'amber',
    };
  }
  if (action === 'escalate' || status === 'escalated') {
    return {
      eyebrow: workflowLabel,
      title: 'Escalated',
      summary: assessment.summary,
      tone: 'amber',
    };
  }
  return {
    eyebrow: workflowLabel,
    title: assessment.label,
    summary: assessment.summary,
    tone: outcomeTone(String(report?.risk?.assessmentOutcome || '').toLowerCase(), hrDecision.tone),
  };
}

function findingTitle(finding) {
  if (Object.prototype.hasOwnProperty.call(FINDING_TITLES, finding.code)) {
    return FINDING_TITLES[finding.code];
  }
  if (finding.message && !/[_|]{2,}|tylo-qie|bbox/i.test(finding.message)) {
    return finding.message;
  }
  return humanizeKey(finding.code) || 'Review item';
}

function hrDecisionCopy(report) {
  const action = String(report?.hrDecision?.action || '').toLowerCase();
  const status = String(report?.status || '').toLowerCase();
  if (action === 'approve' || status === 'verified') {
    return { label: 'Approved', tone: 'green', detail: 'HR has accepted this certificate.' };
  }
  if (action === 'reject' || status === 'rejected') {
    return { label: 'Rejected', tone: 'red', detail: 'HR has rejected this certificate.' };
  }
  if (action === 'hold' || status === 'held') {
    return { label: 'On hold', tone: 'amber', detail: 'HR has placed this review on hold.' };
  }
  if (action === 'escalate' || status === 'escalated') {
    return { label: 'Escalated', tone: 'amber', detail: 'This case was escalated for further review.' };
  }
  if (status === 'discrepancy') {
    return { label: 'Discrepancy', tone: 'red', detail: 'A discrepancy was flagged for HR attention.' };
  }
  if (['queued', 'processing'].includes(status)) {
    return { label: 'Pending', tone: 'amber', detail: 'Automated checks are still running.' };
  }
  return { label: 'Pending', tone: 'amber', detail: 'Waiting for an authorised HR decision.' };
}

function isQieAdminUser(auth = {}) {
  if (typeof auth.isAdmin === 'function' && auth.isAdmin()) return true;
  if (typeof auth.isSuperAdmin === 'function' && auth.isSuperAdmin()) return true;
  const systemRole = String(auth.user?.systemRole || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (systemRole === 'admin' || systemRole === 'super admin') return true;
  const roles = Array.isArray(auth.user?.roles) ? auth.user.roles : [];
  return roles.some((role) => String(role?.name || '').trim().toLowerCase() === 'admin');
}

function buildReadableFields(report) {
  const rows = [
    { label: 'Candidate name', value: displayValue(report.extracted?.holderName) },
    { label: 'Institution', value: displayValue(report.extracted?.institution) },
    { label: 'Qualification', value: displayValue(report.extracted?.qualification) },
    { label: 'Programme', value: displayValue(report.extracted?.programme) },
    { label: 'Award year', value: displayValue(report.extracted?.awardYear) },
    { label: 'Certificate no.', value: displayValue(report.extracted?.referenceNo) },
  ].filter((row) => row.value);

  const fileName = displayValue(report.extracted?.sourceFileName || report.originalName);
  if (fileName) rows.unshift({ label: 'File', value: fileName });
  return rows;
}

function buildAttentionItems(findings = []) {
  const seen = new Set();
  const items = [];
  for (const finding of findings) {
    if (finding.code === 'DEEP_FORENSICS_SKIPPED') continue;
    if (finding.severity === 'low' && finding.category === 'integrity') continue;
    const title = findingTitle(finding);
    if (!title || seen.has(title)) continue;
    seen.add(title);
    items.push(title);
    if (items.length >= 4) break;
  }
  return items;
}

export default function QieReportDialog({
  verificationId = '',
  open = false,
  canReview = false,
  onClose,
  onUpdated,
}) {
  const auth = useAuth() || {};
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notes, setNotes] = useState('');
  const [techOpen, setTechOpen] = useState(false);
  const loadInFlightRef = useRef(false);
  const panelRef = useRef(null);
  useFocusTrap(panelRef, Boolean(open), { preferField: false });

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!verificationId) return;
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    if (!silent) setBusy('load');
    setError('');
    try {
      const res = await api(`/qie/verifications/${verificationId}`);
      setReport(res.data || null);
    } catch (err) {
      setError(err.message || 'Failed to load QIE report');
      setReport(null);
    } finally {
      loadInFlightRef.current = false;
      if (!silent) setBusy('');
    }
  }, [verificationId]);

  useEffect(() => {
    if (!open || !verificationId) return undefined;
    load();
    return undefined;
  }, [open, verificationId, load]);

  useEffect(() => {
    if (!open || !verificationId) return undefined;
    const indicator = String(report?.indicator || '');
    const status = String(report?.status || '');
    if (indicator === 'green' || indicator === 'red') {
      if (!['queued', 'processing', 'hr_review', 'held', 'escalated'].includes(status)) {
        return undefined;
      }
    }
    const shouldPoll = indicator === 'amber'
      || ['queued', 'processing', 'hr_review', 'held', 'escalated'].includes(status);
    if (!shouldPoll) return undefined;
    const timer = setInterval(() => {
      load({ silent: true });
    }, 4000);
    return () => clearInterval(timer);
  }, [open, verificationId, report?.indicator, report?.status, load]);

  useEffect(() => {
    if (!open) {
      setReport(null);
      setNotes('');
      setError('');
      setTechOpen(false);
    }
  }, [open]);

  if (!open) return null;

  const indicator = report?.indicator || 'amber';
  const credentialPassed = Boolean(report?.credentialVerification?.passed);
  const assessmentKey = String(report?.risk?.assessmentOutcome || '').toLowerCase();
  const isAdminActor = isQieAdminUser(auth);
  const canAdminOverrideApprove = Boolean(
    isAdminActor && !credentialPassed && assessmentKey !== 'high_risk',
  );
  const approveBlocked = Boolean(report && !credentialPassed && !canAdminOverrideApprove);
  const history = Array.isArray(report?.history) ? [...report.history].reverse() : [];
  const assessment = ASSESSMENT_COPY[assessmentKey] || {
    label: assessmentKey ? humanizeKey(assessmentKey) : 'Review pending',
    summary: 'Automated checks finished. Please review and decide.',
  };
  const findings = Array.isArray(report?.forensic?.findings) ? report.forensic.findings : [];
  const hrDecision = hrDecisionCopy(report);
  const workflowLabel = STATUS_LABELS[String(report?.status || '').toLowerCase()]
    || humanizeKey(report?.status)
    || 'In progress';
  const identityCheck = report?.credentialVerification?.identityCheck || {};
  const documentAuthenticity = report?.credentialVerification?.documentAuthenticity || {};
  const authoritativeVerification = report?.credentialVerification?.authoritativeVerification || {};
  const identityMeta = IDENTITY_LABELS[identityCheck.status]
    || IDENTITY_LABELS[report?.credentialVerification?.nameMatch === true
      ? 'matched'
      : 'inconclusive'];
  const authMeta = AUTH_LABELS[documentAuthenticity.status]
    || (report?.forensic?.aiWatermarkOnly ? AUTH_LABELS.review : AUTH_LABELS.clear);
  const authoritativeMeta = AUTHORITATIVE_LABELS[authoritativeVerification.status]
    || AUTHORITATIVE_LABELS.not_checked;

  const expectedName = displayValue(
    identityCheck.expectedHolderName || report?.credentialVerification?.expectedHolderName,
  );
  const extractedName = displayValue(
    identityCheck.extractedHolderName || report?.extracted?.holderName,
  );

  let identityRemark = 'Name check not available';
  if (identityCheck.status === 'matched' && extractedName) {
    identityRemark = `Matched · ${extractedName}`;
  } else if (identityCheck.status === 'mismatch' && expectedName) {
    identityRemark = `Expected ${expectedName}${extractedName ? ` · found ${extractedName}` : ''}`;
  } else if (expectedName && !extractedName) {
    identityRemark = `Could not read name · expected ${expectedName}`;
  } else if (!extractedName) {
    identityRemark = 'Name not readable from document';
  }
  const identityDetail = identityCheck.details
    || (expectedName || extractedName
      ? `Expected: ${expectedName || 'Not provided'}. From document: ${extractedName || 'Not available'}.`
      : identityRemark);

  const authenticityScoreValue = report?.forensic?.authenticityScore ?? report?.risk?.authenticityScore;
  let authenticityRemark = 'No authenticity remark';
  if (documentAuthenticity.status === 'clear') {
    authenticityRemark = 'No major visual concerns flagged';
  } else if (documentAuthenticity.status === 'concerns') {
    authenticityRemark = 'Visual concerns need manual review';
  } else if (documentAuthenticity.status === 'review' || report?.forensic?.aiWatermarkOnly) {
    authenticityRemark = 'Authenticity markers need a human check';
  } else if (authenticityScoreValue != null) {
    authenticityRemark = `Forensic score ${authenticityScoreValue}/100`;
  }
  const authenticityDetail = documentAuthenticity.details
    || (authenticityScoreValue != null
      ? `${authenticityRemark}. Forensic score: ${authenticityScoreValue}/100.`
      : authenticityRemark);

  let credentialRemark = 'Credential check pending';
  if (credentialPassed) {
    credentialRemark = 'Ready for approve path';
  } else if (authoritativeVerification.status === 'not_checked') {
    credentialRemark = 'Issuer / registry not checked';
  } else if (authoritativeVerification.status === 'failed') {
    credentialRemark = 'Authoritative check failed';
  } else if (authoritativeVerification.status === 'verified') {
    credentialRemark = 'Authoritative check verified';
  }
  const credentialDetail = report?.credentialVerification?.details
    || authoritativeVerification.details
    || credentialRemark;

  let decisionRemark = 'Waiting for HR decision';
  if (hrDecision.label === 'Approved') {
    decisionRemark = report?.hrDecision?.notes
      ? report.hrDecision.notes
      : 'Certificate accepted by HR';
  } else if (hrDecision.label === 'Rejected') {
    decisionRemark = report?.hrDecision?.notes
      ? report.hrDecision.notes
      : 'Certificate rejected by HR';
  } else if (hrDecision.label === 'On hold') {
    decisionRemark = 'Review placed on hold';
  } else if (hrDecision.label === 'Escalated') {
    decisionRemark = 'Escalated for further review';
  } else if (hrDecision.label === 'Discrepancy') {
    decisionRemark = 'Discrepancy flagged for attention';
  }
  const decisionDetail = report?.hrDecision?.notes
    || (hrDecision.detail || decisionRemark);

  const detailFields = report ? buildReadableFields(report) : [];
  const attentionItems = buildAttentionItems(findings);
  const authenticityScore = authenticityScoreValue;
  const ocrScore = report?.ocr?.accuracyScore ?? report?.risk?.ocrAccuracyScore;
  const outcome = report
    ? resolveOutcomeCopy(report, assessment, hrDecision, workflowLabel)
    : null;
  const statusKey = String(report?.status || '').toLowerCase();
  const decisionLocked = ['verified', 'rejected'].includes(statusKey);
  const decisionOpen = ['hr_review', 'held', 'escalated', 'discrepancy'].includes(statusKey);

  async function runReanalyze() {
    setBusy('reanalyze');
    setError('');
    try {
      const res = await api(`/qie/verifications/${verificationId}/reanalyze`, { method: 'POST', body: {} });
      setReport(res.data || null);
      onUpdated?.(res.data);
    } catch (err) {
      setError(err.message || 'Reanalysis failed');
    } finally {
      setBusy('');
    }
  }

  async function runHr(action) {
    setBusy(action);
    setError('');
    try {
      const res = await api(`/qie/verifications/${verificationId}/hr-decision`, {
        method: 'POST',
        body: { action, notes },
      });
      setReport(res.data || null);
      onUpdated?.(res.data);
    } catch (err) {
      setError(err.message || 'HR decision failed');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="qie-report-backdrop" role="presentation" onClick={onClose}>
      <aside
        ref={panelRef}
        tabIndex={-1}
        className="qie-report-panel qie-report-panel--compact"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qie-report-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="qie-report-header">
          <div>
            <h3 id="qie-report-title" className="qie-report-title">Certificate review</h3>
            <p className="qie-report-subtitle">Educational qualification</p>
          </div>
          <CloseButton onClick={onClose} label="Close report" />
        </div>

        <div className="qie-report-scroll">
          {error ? <FeedbackBanner variant="error">{error}</FeedbackBanner> : null}
          {busy === 'load' && !report ? <p className="muted">Loading review…</p> : null}

          {report && outcome ? (
            <>
              <section className={`qie-outcome qie-outcome--${outcome.tone || indicator}`}>
                <div className="qie-outcome__icon" aria-hidden="true">
                  <QieIndicatorMark
                    indicator={outcome.tone === 'green' && report?.tyloCertified ? 'certified' : (outcome.tone || indicator)}
                    tyloCertified={Boolean(report?.tyloCertified)}
                  />
                </div>
                <div className="qie-outcome__body">
                  <p className="qie-outcome__eyebrow">{outcome.eyebrow}</p>
                  <h4 className="qie-outcome__title">{outcome.title}</h4>
                  <p className="qie-outcome__summary">{outcome.summary}</p>
                </div>
              </section>

              <section className="qie-report-board">
                <div className="qie-report-board__block">
                  <h4>Checks</h4>
                  <div className="qie-check-list" role="list">
                    <CheckRow
                      label="Identity"
                      tone={identityMeta.tone}
                      status={identityMeta.label}
                      remark={identityRemark}
                      detail={identityDetail}
                    />
                    <CheckRow
                      label="Authenticity"
                      tone={authMeta.tone}
                      status={authMeta.label}
                      remark={authenticityRemark}
                      detail={authenticityDetail}
                    />
                    <CheckRow
                      label="Credential"
                      tone={credentialPassed ? 'green' : authoritativeMeta.tone}
                      status={credentialPassed ? 'Ready' : authoritativeMeta.label}
                      remark={credentialRemark}
                      detail={credentialDetail}
                    />
                    <CheckRow
                      label="Decision"
                      tone={hrDecision.tone}
                      status={hrDecision.label}
                      remark={decisionRemark}
                      detail={decisionDetail}
                    />
                  </div>
                </div>

                <div className="qie-report-board__block">
                  <h4>From the certificate</h4>
                  {detailFields.length ? (
                    <div className="qie-report-grid qie-report-grid--compact">
                      {detailFields.map((field) => (
                        <Field key={field.label} label={field.label} value={field.value} />
                      ))}
                    </div>
                  ) : (
                    <p className="qie-empty-note">
                      No fields could be read. Check the file visually before deciding.
                    </p>
                  )}
                </div>

                {attentionItems.length ? (
                  <div className="qie-report-board__block">
                    <h4>Worth checking</h4>
                    <ul className="qie-attention-list">
                      {attentionItems.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="qie-report-board__block qie-report-board__block--tech">
                  <button
                    type="button"
                    className="qie-tech-toggle"
                    aria-expanded={techOpen}
                    onClick={() => setTechOpen((openState) => !openState)}
                  >
                    <span>More details</span>
                    <span aria-hidden="true">{techOpen ? '−' : '+'}</span>
                  </button>
                  {techOpen ? (
                    <div className="qie-tech-panel">
                      <div className="qie-report-grid qie-report-grid--compact">
                        <Field label="Verification ID" value={report._id || verificationId || '—'} />
                        <Field label="Document One ID" value={report.documentId || '—'} />
                        <Field
                          label="Authenticity score"
                          value={authenticityScore != null ? String(authenticityScore) : '—'}
                        />
                        <Field label="OCR accuracy" value={ocrScore != null ? String(ocrScore) : '—'} />
                        <Field label="Risk level" value={report.risk?.level || '—'} />
                        <Field label="Status" value={report.status || '—'} />
                      </div>
                      <ul className="qie-report-history">
                        {history.slice(0, 6).map((entry, idx) => (
                          <li key={`${entry.at}-${entry.action}-${idx}`}>
                            <strong>{entry.action}</strong>
                            <span className="muted">
                              {entry.at ? ` · ${formatDateTime(entry.at)}` : ''}
                              {entry.actorEmail ? ` · ${entry.actorEmail}` : ''}
                            </span>
                          </li>
                        ))}
                        {!history.length ? <li className="muted">No history yet</li> : null}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </section>
            </>
          ) : null}
        </div>

        <div className="qie-report-footer">
          {canReview && decisionOpen ? (
            <>
              <div className="field qie-report-notes">
                <label htmlFor="qie-hr-notes">Decision notes</label>
                <input
                  id="qie-hr-notes"
                  className="field-input"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional notes"
                  disabled={Boolean(busy)}
                />
              </div>
              <div className="qie-report-actions">
                <div className="qie-report-actions__primary">
                  {HR_ACTIONS.map((action) => (
                    <button
                      key={action.id}
                      type="button"
                      className={`btn btn-compact${action.variant === 'secondary' ? ' secondary' : ''}${action.variant === 'danger' ? ' danger' : ''}`}
                      disabled={Boolean(busy) || (action.id === 'approve' && approveBlocked)}
                      title={
                        action.id === 'approve' && approveBlocked
                          ? assessmentKey === 'high_risk'
                            ? 'High-risk documents cannot be approved while credential verification failed'
                            : 'Identity verification must pass before approve'
                          : action.id === 'approve' && canAdminOverrideApprove
                            ? 'Admin manual approve (credential gate overridden)'
                            : undefined
                      }
                      onClick={() => runHr(action.id)}
                    >
                      {busy === action.id ? 'Saving…' : action.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="btn secondary btn-compact qie-report-actions__reanalyze"
                  disabled={Boolean(busy)}
                  onClick={runReanalyze}
                  title="Runs a full deep scan. Use when another pass is needed."
                >
                  {busy === 'reanalyze' ? 'Reanalyzing…' : 'Reanalyze'}
                </button>
              </div>
            </>
          ) : (
            <div className="qie-report-footer-done">
              {decisionLocked && report?.hrDecision?.notes ? (
                <p className="qie-report-footer-done__notes">
                  <span className="qie-report-footer-done__label">Notes</span>
                  {report.hrDecision.notes}
                </p>
              ) : null}
              <div className="qie-report-footer-done__actions">
                {canReview && !decisionLocked ? (
                  <button
                    type="button"
                    className="btn secondary btn-compact"
                    disabled={Boolean(busy)}
                    onClick={runReanalyze}
                    title="Runs a full deep scan. Use when another pass is needed."
                  >
                    {busy === 'reanalyze' ? 'Reanalyzing…' : 'Reanalyze'}
                  </button>
                ) : null}
                {canReview && decisionLocked ? (
                  <button
                    type="button"
                    className="btn secondary btn-compact"
                    disabled={Boolean(busy)}
                    onClick={runReanalyze}
                    title="Re-run analysis. Clears the current decision."
                  >
                    {busy === 'reanalyze' ? 'Reanalyzing…' : 'Reanalyze'}
                  </button>
                ) : null}
                <button type="button" className="btn btn-compact" onClick={onClose}>
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
