import { Plus } from 'lucide-react';
import {
  amountInWordsIndian,
  computeInvoiceTotals,
  formatDisplayDate,
  formatInr,
  getLineGstRateDisplay,
  patchLineGstRate,
  resolveLineGstRates,
  resolveTaxColumnLabels,
  resolveTaxMode,
} from '../invoiceGenerator/invoiceCalculations.js';
import {
  InlineField,
  InlineTableInput,
  InlineTextarea,
  InlineLabelContext,
} from '../documentGenerator/inlineEdit.jsx';
import '../documentGenerator/inline-edit.css';
import { defaultLineItem, MAX_INVOICE_LINE_ITEMS, isStaleMsmeDeclaration, isStaleProformaDeclaration } from '../invoiceGenerator/invoiceStorage.js';
import '../invoiceGenerator/tylo-invoice-template.css';
import { LANDSCAPE_DOC_CONFIGS } from './landscapeDocConfigs.js';
import { formatCompanyLetterhead } from './companyLetterhead.js';
import { orgBrandCssVars } from './orgBrandColors.js';
import { formatStateLine, parseStateLine } from '../builder/stateLine.js';
import {
  applyClickToSign,
  clearClickToSign,
  isClickToSignSignature,
  resolveClickToSignName,
} from './clickToSign.js';
import ClickToSignStamp from './ClickToSignStamp.jsx';

const CREDIT_REASONS = [
  'Rate Revision / Cancellation / Service Adjustment',
  'Rate Revision',
  'Cancellation',
  'Service Adjustment',
];

const DEBIT_REASONS = [
  'Additional Service / Underbilling / Rate Revision / Tax Adjustment',
  'Additional Service',
  'Underbilling',
  'Rate Revision',
  'Tax Adjustment',
];

function money(n) {
  return formatInr(n);
}

function applyStateLine(onUpdate, prefix, value) {
  const { stateName, stateCode } = parseStateLine(value);
  onUpdate?.(`${prefix}.stateName`, stateName);
  onUpdate?.(`${prefix}.stateCode`, stateCode);
}

function Field({
  label,
  value,
  onChange,
  editable,
  placeholder = '—',
  type = 'text',
  full = false,
  area = false,
  mono = false,
}) {
  return (
    <div className={`ti-field${full ? ' ti-field--full' : ''}`}>
      <span className="ti-field-label">{label}</span>
      <div className="ti-field-value">
        {editable ? (
          area ? (
            <InlineTextarea aria-label={label} value={value || ''} onChange={onChange} placeholder={placeholder} rows={2} />
          ) : (
            <InlineField aria-label={label} type={type} value={value || ''} onChange={onChange} placeholder={placeholder} mono={mono} />
          )
        ) : type === 'date' ? (
          formatDisplayDate(value) || placeholder
        ) : (
          value || placeholder
        )}
      </div>
    </div>
  );
}

function MetaCell({ label, hint, children }) {
  return (
    <div className="ti-meta-cell">
      <span className="ti-meta-label">{label}</span>
      {hint ? <span className="ti-meta-hint">{hint}</span> : null}
      <div className="ti-meta-value">
        <InlineLabelContext.Provider value={label}>{children}</InlineLabelContext.Provider>
      </div>
    </div>
  );
}

function SummaryRow({ label, value, editable = false, onChange, placeholder = '0.00' }) {
  return (
    <div className="ti-totals-row">
      <span className="ti-totals-row__label">{label}</span>
      <span className="ti-totals-row__value">
        {editable ? (
          <InlineTableInput aria-label={label} value={value} onChange={onChange} align="right" placeholder={placeholder} />
        ) : (
          value
        )}
      </span>
      <span className="ti-totals-row__gst" aria-hidden="true" />
    </div>
  );
}

function SummaryRows({
  totals,
  isNil,
  forceNilTax,
  taxMode,
  showAdjustments,
  adj,
  money,
  editable = false,
  onUpdate,
}) {
  const nilTax = forceNilTax ?? isNil;
  const cgst = nilTax || taxMode !== 'cgst_sgst' ? 0 : totals.totalCgstAmount;
  const sgst = nilTax || taxMode !== 'cgst_sgst' ? 0 : totals.totalSgstAmount;
  const igst = nilTax || taxMode !== 'igst' ? 0 : totals.totalIgstAmount;
  const roundOffDisplay =
    adj?.roundOff !== undefined && adj?.roundOff !== null && String(adj.roundOff).trim() !== ''
      ? adj.roundOff
      : totals.roundOff;

  return (
    <>
      <SummaryRow label="Taxable Value" value={money(totals.subtotal)} />
      <SummaryRow label="CGST" value={money(cgst)} />
      <SummaryRow label="SGST" value={money(sgst)} />
      <SummaryRow label="IGST" value={money(igst)} />
      {showAdjustments && Number(adj.cnAmount) ? (
        <SummaryRow label="Less: Credit Note" value={money(adj.cnAmount)} />
      ) : null}
      {showAdjustments && Number(adj.dnAmount) ? (
        <SummaryRow label="Add: Debit Note" value={money(adj.dnAmount)} />
      ) : null}
      {showAdjustments && Number(adj.advanceReceived) ? (
        <SummaryRow label="Less: Advance" value={money(adj.advanceReceived)} />
      ) : null}
      <SummaryRow
        label="Round Off"
        value={editable ? roundOffDisplay : money(totals.roundOff)}
        editable={editable}
        onChange={(v) => onUpdate?.('adjustments.roundOff', v)}
      />
    </>
  );
}

/** Amount In Words (Bank width) | Totals card Taxable→TOTAL (Ship To layout / Payment width) */
function WordsAndTotalsBlock({
  totals,
  isNil,
  forceNilTax,
  taxMode,
  showAdjustments,
  adj,
  totalLabel,
  amountWords,
  money,
  editable = false,
  onUpdate,
}) {
  return (
    <div className="ti-words-total">
      <div className="ti-words-total__left">
        <div className="ti-words-total__words">
          <strong>Amount In Words:</strong> Rupees {amountWords || '____________________ Only.'}
        </div>
      </div>

      <div className="ti-card ti-card--totals">
        <div className="ti-card-body ti-card-body--totals">
          <SummaryRows
            totals={totals}
            isNil={isNil}
            forceNilTax={forceNilTax}
            taxMode={taxMode}
            showAdjustments={showAdjustments}
            adj={adj}
            money={money}
            editable={editable}
            onUpdate={onUpdate}
          />
        </div>
        <div className="ti-totals-grand">
          <span className="ti-totals-grand__label">{totalLabel}</span>
          <span className="ti-totals-grand__value">{money(totals.grandTotal)}</span>
          <span className="ti-totals-grand__gst" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

export default function LandscapeInvoiceLikePreview({
  form,
  previewRef,
  editable = false,
  onUpdate,
  onUpdateLine,
  onAddLine,
  onUpdateTerm,
  onAddTerm,
  onRemoveTerm,
  config = {},
}) {
  const cfg = {
    ...(LANDSCAPE_DOC_CONFIGS[config.docKey] || LANDSCAPE_DOC_CONFIGS.invoice),
    ...config,
  };

  const {
    docKey,
    documentTitle,
    docNoLabel,
    dateLabel,
    dueLabel,
    totalLabel,
    gstMode,
    leftPartyTitle,
    rightPartyTitle,
    billNameLabel,
    shipNameLabel,
    shipGstinLabel,
    paymentTermsTitle,
    bankNote,
    defaultTerms,
    defaultDeclaration,
    showPoMeta,
    showPlaceOfSupply,
    showReverseCharge,
    showOriginalInvoice,
    originalRefField,
    reasonField,
    reasonLabel,
    showReasonOnPreview = true,
    lockOriginalInvoiceDate = false,
    showAdjustments,
    showTermsEditor,
    metaLayout,
    datesFromApproval,
  } = cfg;

  const isNil = gstMode === 'nil';
  const isBosHeader = metaLayout === 'bos-header';
  const datesLockedToApproval = Boolean(datesFromApproval);
  const isCreditDoc = docKey === 'credit-note';
  const REASONS = isCreditDoc ? CREDIT_REASONS : DEBIT_REASONS;

  const { company, bank, billTo, shipTo, invoice, signature } = form || {};
  const taxColumnLabels = resolveTaxColumnLabels(form);
  const hsnSacLabel = taxColumnLabels.hsnSacLabel;
  // Seller (company) vs customer billing (billTo) state → IGST or CGST+SGST
  const taxMode = resolveTaxMode(billTo?.stateCode, company?.stateCode);

  const rawLines = form?.lineItems?.length
    ? form.lineItems
    : [
        defaultLineItem(
          isNil
            ? { description: 'Healthcare Camp / Activation Services', igstRate: 0, cgstRate: 0, sgstRate: 0 }
            : { description: 'Healthcare Camp / Activation Services', igstRate: 18, cgstRate: 9, sgstRate: 9 }
        ),
      ];
  const ratedLines = rawLines.map((line) => ({ ...line, ...resolveLineGstRates(line, taxMode) }));
  // Bill of Supply defaults to nil tax, but if a GST% is set on any line, apply it so
  // panel + inline GST Rate % stay connected to taxable amounts on the preview.
  const hasPositiveGst = ratedLines.some((line) => {
    const rate =
      taxMode === 'igst'
        ? Number(line.igstRate) || 0
        : (Number(line.cgstRate) || 0) + (Number(line.sgstRate) || 0);
    return rate > 0;
  });
  const forceNilTax = isNil && !hasPositiveGst;
  const effectiveLines = forceNilTax
    ? ratedLines.map((line) => ({ ...line, igstRate: 0, cgstRate: 0, sgstRate: 0 }))
    : ratedLines;

  const adj = form?.adjustments || {};
  const totals = computeInvoiceTotals(effectiveLines, taxMode, {
    cnAmount: showAdjustments ? adj.cnAmount || 0 : 0,
    dnAmount: showAdjustments ? adj.dnAmount || 0 : 0,
    advanceReceived: showAdjustments ? adj.advanceReceived || 0 : 0,
    roundOff: adj.roundOff,
  });

  const legal = company?.legalName || '—';
  const hasLogo = Boolean(company?.logoDataUrl);
  const words = amountInWordsIndian(totals.grandTotal);
  const realTerms =
    Array.isArray(form?.terms) && form.terms.length
      ? form.terms
      : Array.isArray(defaultTerms)
        ? defaultTerms
        : [defaultTerms || ''];
  const defaultTermFallback = Array.isArray(defaultTerms) ? defaultTerms[0] : defaultTerms;
  const generatedDeclaration =
    typeof defaultDeclaration === 'function' ? defaultDeclaration(company) : defaultDeclaration;
  const declarationText =
    form?.declaration &&
    !isStaleMsmeDeclaration(form.declaration) &&
    !isStaleProformaDeclaration(form.declaration)
      ? form.declaration
      : generatedDeclaration || form?.declaration || '';

  const handleUpdateTerm =
    onUpdateTerm || ((index, value) => onUpdate?.(`terms.${index}`, value));
  const handleAddTerm = onAddTerm || (() => onUpdate?.(`terms.${realTerms.length}`, ''));
  const handleRemoveTerm =
    onRemoveTerm ||
    ((index) => {
      const source = Array.isArray(form?.terms) && form.terms.length ? form.terms : realTerms;
      onUpdate?.('terms', source.filter((_, i) => i !== index));
    });

  const letterhead = formatCompanyLetterhead(company);

  const placeOfSupplyDisplay =
    invoice?.placeOfSupplyState ||
    [billTo?.stateName, billTo?.stateCode].filter(Boolean).join(' / ') ||
    invoice?.placeOfSupply ||
    '';

  return (
    <div ref={previewRef} className="invoice-print-root">
      <article
        className={`tylo-invoice tylo-invoice--${docKey}`}
        aria-label={documentTitle}
        style={orgBrandCssVars(company)}
      >
        <header className="ti-header">
          <div className="ti-header-brand">
            {hasLogo ? (
              <img src={company.logoDataUrl} alt={legal} className="ti-logo" />
            ) : (
              <>
                <span className="ti-logo-text">TYLO</span>
                <span className="ti-tagline">{company?.brandLine || ''}</span>
              </>
            )}
          </div>

          <div className="ti-header-company">
            {(letterhead.legalName || letterhead.address) ? (
              <p className="ti-company-line1">
                {letterhead.legalName ? (
                  <strong className="ti-company-legal">{letterhead.legalName}</strong>
                ) : null}
                {letterhead.legalName && letterhead.address ? (
                  <span className="ti-company-sep" aria-hidden="true">
                    {' '}
                    •{' '}
                  </span>
                ) : null}
                {letterhead.address ? (
                  <span className="ti-company-addr">{letterhead.address}</span>
                ) : null}
              </p>
            ) : null}
            {letterhead.metaParts?.length ? (
              <p className="ti-company-line2">
                {letterhead.metaParts.map((part, i) => (
                  <span key={part} className="ti-company-meta-part">
                    {i > 0 ? <span className="ti-company-meta-pipe" aria-hidden="true">|</span> : null}
                    {part}
                  </span>
                ))}
              </p>
            ) : null}
          </div>

          <div className="ti-header-doc">
            <span className="ti-doc-badge">{documentTitle}</span>
          </div>
        </header>

        {/* Document meta — Header for Bill of Supply; shared grid for other docs */}
        <div className={`ti-meta-grid${isBosHeader ? ' ti-meta-grid--bos-header' : ''}`}>
          {isBosHeader ? (
            <>
              <div className="ti-meta-section-label" aria-hidden="true">
                Header
              </div>
              <MetaCell label={dateLabel} hint={editable ? 'Same as approval date' : undefined}>
                {invoice?.issueDate ? (
                  formatDisplayDate(invoice.issueDate)
                ) : editable ? (
                  <span className="ti-meta-placeholder">Set on approval</span>
                ) : (
                  'DD-MM-YYYY'
                )}
              </MetaCell>
              <MetaCell label="PO / WO No.">
                {editable ? (
                  <InlineField
                    value={invoice?.poReference || ''}
                    onChange={(v) => onUpdate?.('invoice.poReference', v)}
                    placeholder="—"
                  />
                ) : (
                  invoice?.poReference || '—'
                )}
              </MetaCell>
              <MetaCell label="PO / WO Date">
                {editable ? (
                  <InlineField
                    type="date"
                    value={invoice?.poDate || ''}
                    onChange={(v) => onUpdate?.('invoice.poDate', v)}
                  />
                ) : (
                  formatDisplayDate(invoice?.poDate) || 'DD-MM-YYYY'
                )}
              </MetaCell>
              <MetaCell label={dueLabel} hint={editable ? '30 days from approval' : undefined}>
                {invoice?.dueDate ? (
                  formatDisplayDate(invoice.dueDate)
                ) : editable ? (
                  <span className="ti-meta-placeholder">Set on approval</span>
                ) : (
                  'DD-MM-YYYY'
                )}
              </MetaCell>
              <MetaCell label="Project / Service Period">
                {editable ? (
                  <InlineField
                    value={invoice?.servicePeriod || invoice?.projectName || ''}
                    onChange={(v) => {
                      onUpdate?.('invoice.servicePeriod', v);
                      onUpdate?.('invoice.projectName', v);
                    }}
                    placeholder="—"
                  />
                ) : (
                  invoice?.servicePeriod || invoice?.projectName || '—'
                )}
              </MetaCell>
              <MetaCell label={docNoLabel}>
                <span className="ti-doc-meta-value--mono">
                  {invoice?.documentNumber || (editable ? 'Assigned on approval' : '—')}
                </span>
              </MetaCell>
            </>
          ) : (
            <>
          <MetaCell label={docNoLabel}>
            <span className="ti-doc-meta-value--mono">
              {invoice?.documentNumber || (editable ? 'Assigned on approval' : '—')}
            </span>
          </MetaCell>
          <MetaCell label={dateLabel}>
            {formatDisplayDate(invoice?.issueDate) || 'DD-MM-YYYY'}
          </MetaCell>
          <MetaCell label={dueLabel}>
            {editable && !datesLockedToApproval ? (
              <InlineField
                type="date"
                value={invoice?.dueDate || ''}
                onChange={(v) => onUpdate?.('invoice.dueDate', v)}
              />
            ) : (
              formatDisplayDate(invoice?.dueDate) || 'DD-MM-YYYY'
            )}
          </MetaCell>

          {showPoMeta ? (
            <>
              <MetaCell label="PO / WO No.">
                {editable ? (
                  <InlineField
                    value={invoice?.poReference || ''}
                    onChange={(v) => onUpdate?.('invoice.poReference', v)}
                    placeholder="—"
                  />
                ) : (
                  invoice?.poReference || '—'
                )}
              </MetaCell>
              <MetaCell label="PO / WO Date">
                {editable ? (
                  <InlineField
                    type="date"
                    value={invoice?.poDate || ''}
                    onChange={(v) => onUpdate?.('invoice.poDate', v)}
                  />
                ) : (
                  formatDisplayDate(invoice?.poDate) || 'DD-MM-YYYY'
                )}
              </MetaCell>
              <MetaCell label="Project / Service Period">
                {editable ? (
                  <InlineField
                    value={invoice?.servicePeriod || invoice?.projectName || ''}
                    onChange={(v) => {
                      onUpdate?.('invoice.servicePeriod', v);
                      onUpdate?.('invoice.projectName', v);
                    }}
                    placeholder="—"
                  />
                ) : (
                  invoice?.servicePeriod || invoice?.projectName || '—'
                )}
              </MetaCell>
            </>
          ) : null}

          {showPlaceOfSupply || showReverseCharge ? (
            <>
              {showPlaceOfSupply ? (
                <MetaCell label="Place of Supply">
                  {editable ? (
                    <InlineField
                      value={placeOfSupplyDisplay}
                      onChange={(v) => {
                        onUpdate?.('invoice.placeOfSupplyState', v);
                        onUpdate?.('billTo.stateName', v);
                      }}
                      placeholder="State / State Code"
                    />
                  ) : (
                    placeOfSupplyDisplay || '—'
                  )}
                </MetaCell>
              ) : (
                <MetaCell label=""> </MetaCell>
              )}
              {showReverseCharge ? (
                <MetaCell label="Reverse Charge">
                  {editable ? (
                    <select
                      className="ei-inline"
                      aria-label="Reverse charge"
                      value={invoice?.reverseCharge === 'Y' ? 'Y' : 'N'}
                      onChange={(e) => onUpdate?.('invoice.reverseCharge', e.target.value)}
                    >
                      <option value="N">No</option>
                      <option value="Y">Yes</option>
                    </select>
                  ) : (
                    invoice?.reverseCharge === 'Y' ? 'Yes' : 'No'
                  )}
                </MetaCell>
              ) : (
                <MetaCell label=""> </MetaCell>
              )}
              <MetaCell label=""> </MetaCell>
            </>
          ) : null}

          {showOriginalInvoice ? (
            <>
              <MetaCell label="Original Invoice No.">
                {editable ? (
                  <InlineField
                    value={invoice?.[originalRefField] || ''}
                    onChange={(v) => onUpdate?.(`invoice.${originalRefField}`, v)}
                    placeholder="TCIN26-27/08/001"
                    mono
                  />
                ) : (
                  invoice?.[originalRefField] || '—'
                )}
              </MetaCell>
              <MetaCell label="Original Invoice Date">
                {editable && !lockOriginalInvoiceDate ? (
                  <InlineField
                    type="date"
                    value={invoice?.originalInvoiceDate || ''}
                    onChange={(v) => onUpdate?.('invoice.originalInvoiceDate', v)}
                  />
                ) : (
                  formatDisplayDate(invoice?.originalInvoiceDate) || 'DD-MM-YYYY'
                )}
              </MetaCell>
              {showReasonOnPreview && reasonField ? (
                <MetaCell label={reasonLabel || 'Reason'}>
                  {editable ? (
                    <select
                      className="ei-inline"
                      aria-label={reasonLabel || 'Reason'}
                      value={invoice?.[reasonField] || REASONS[0]}
                      onChange={(e) => onUpdate?.(`invoice.${reasonField}`, e.target.value)}
                    >
                      {REASONS.map((reason) => (
                        <option key={reason} value={reason}>
                          {reason}
                        </option>
                      ))}
                    </select>
                  ) : (
                    invoice?.[reasonField] || REASONS[0]
                  )}
                </MetaCell>
              ) : null}
            </>
          ) : null}
            </>
          )}
        </div>

        {/* Parties — letterhead Bill To | Ship To / Service Location */}
        <div className="ti-cards ti-cards--parties">
          <div className="ti-card">
            <p className="ti-card-title">{leftPartyTitle}</p>
            <div className="ti-card-body">
              <div className="ti-field-row">
                <Field
                  label={billNameLabel}
                  value={billTo?.name}
                  onChange={(v) => onUpdate?.('billTo.name', v)}
                  editable={editable}
                />
                <Field
                  label="Contact Name"
                  value={billTo?.contactPerson}
                  onChange={(v) => onUpdate?.('billTo.contactPerson', v)}
                  editable={editable}
                  placeholder="—"
                />
              </div>
              <Field
                full
                area
                label="Address"
                value={billTo?.address}
                onChange={(v) => onUpdate?.('billTo.address', v)}
                editable={editable}
              />
              <div className="ti-field-row">
                <Field
                  label="GSTIN"
                  value={billTo?.gstin}
                  onChange={(v) => onUpdate?.('billTo.gstin', v)}
                  editable={editable}
                />
                <Field
                  label="State Name / State Code"
                  value={formatStateLine(billTo)}
                  onChange={(v) => applyStateLine(onUpdate, 'billTo', v)}
                  editable={editable}
                  placeholder="Maharashtra / 27"
                />
              </div>
            </div>
          </div>

          <div className="ti-card">
            <p className="ti-card-title">{rightPartyTitle}</p>
            <div className="ti-card-body">
              <div className="ti-field-row">
                <Field
                  label={shipNameLabel}
                  value={shipTo?.name}
                  onChange={(v) => onUpdate?.('shipTo.name', v)}
                  editable={editable}
                />
                <Field
                  label="Contact Name"
                  value={shipTo?.contactPerson}
                  onChange={(v) => onUpdate?.('shipTo.contactPerson', v)}
                  editable={editable}
                  placeholder="—"
                />
              </div>
              <Field
                full
                area
                label="Address"
                value={shipTo?.address}
                onChange={(v) => onUpdate?.('shipTo.address', v)}
                editable={editable}
              />
              <div className="ti-field-row">
                <Field
                  label={shipGstinLabel}
                  value={shipTo?.gstin}
                  onChange={(v) => onUpdate?.('shipTo.gstin', v)}
                  editable={editable}
                />
                <Field
                  label="State Name / State Code"
                  value={formatStateLine(shipTo)}
                  onChange={(v) => applyStateLine(onUpdate, 'shipTo', v)}
                  editable={editable}
                  placeholder="Maharashtra / 27"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Line items — letterhead columns */}
        <section className="ti-lines-section">
          <table className="ti-lines ti-lines--letterhead">
            <colgroup>
              <col className="ti-col-num" />
              <col className="ti-col-desc" />
              <col className="ti-col-sac" />
              <col className="ti-col-qty" />
              <col className="ti-col-rate" />
              <col className="ti-col-taxable" />
              <col className="ti-col-taxpct" />
            </colgroup>
            <thead>
              <tr>
                <th className="ti-th-num">Sr.</th>
                <th className="ti-th-desc">Description of Services</th>
                <th className="ti-th-sac">{hsnSacLabel}</th>
                <th className="ti-th-qty">Qty</th>
                <th className="ti-th-r">Rate (₹)</th>
                <th className="ti-th-r">Taxable Value (₹)</th>
                <th className="ti-th-tax">GST Rate %</th>
              </tr>
            </thead>
            <tbody>
              {rawLines.map((line, index) => {
                const computed = totals.lines[index] || {};
                const rateDisplay = getLineGstRateDisplay(line, taxMode);
                return (
                  <tr key={line.id || index}>
                    <td data-label="Line" className="ti-num">{index + 1}</td>
                    <td data-label="Description" className="ti-desc">
                      {editable ? (
                        <InlineTextarea
                          aria-label="Description"
                          rows={Math.min(2, Math.max(1, String(line.description || '').split('\n').length))}
                          maxLines={2}
                          shiftEnterNewline
                          value={line.description || ''}
                          onChange={(v) => onUpdateLine?.(index, { description: v })}
                          placeholder="Healthcare Camp / Activation Services"
                        />
                      ) : (
                        line.description || '—'
                      )}
                    </td>
                    <td data-label="HSN / SAC" className="ti-sac">
                      {editable ? (
                        <InlineTableInput
                          aria-label="HSN or SAC"
                          value={line.hsnSac || ''}
                          onChange={(v) => onUpdateLine?.(index, { hsnSac: v })}
                          align="center"
                        />
                      ) : (
                        line.hsnSac || '—'
                      )}
                    </td>
                    <td data-label="Qty" className="ti-qty">
                      {editable ? (
                        <InlineTableInput
                          aria-label="Quantity"
                          value={line.qty}
                          onChange={(v) => onUpdateLine?.(index, { qty: Number(v) })}
                          align="center"
                        />
                      ) : (
                        line.qty
                      )}
                    </td>
                    <td data-label="Rate (₹)" className="ti-r">
                      {editable ? (
                        <InlineTableInput
                          aria-label="Rate"
                          value={line.rate}
                          onChange={(v) => onUpdateLine?.(index, { rate: v === '' ? '' : Number(v) })}
                          align="right"
                          format="inr"
                          placeholder="0.00"
                        />
                      ) : (
                        money(line.rate)
                      )}
                    </td>
                    <td data-label="Taxable value (₹)" className="ti-r">{money(computed.taxableAmount)}</td>
                    <td data-label="GST rate %" className="ti-num ti-tax-rate">
                      {editable ? (
                        <InlineTableInput
                          aria-label="GST rate"
                          value={rateDisplay}
                          onChange={(v) => onUpdateLine?.(index, patchLineGstRate(v, taxMode))}
                          align="center"
                          placeholder="0"
                        />
                      ) : rateDisplay === '' || rateDisplay == null ? (
                        isNil ? '0.00' : '—'
                      ) : (
                        `${rateDisplay}%`
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {editable && rawLines.length < MAX_INVOICE_LINE_ITEMS ? (
            <button type="button" className="ti-add-line" onClick={() => onAddLine?.()}>
              <Plus size={16} aria-hidden="true" />
              Add line
            </button>
          ) : null}
        </section>

        <WordsAndTotalsBlock
          totals={totals}
          isNil={isNil}
          forceNilTax={forceNilTax}
          taxMode={taxMode}
          showAdjustments={showAdjustments}
          adj={adj}
          totalLabel={totalLabel}
          amountWords={words}
          money={money}
          editable={editable}
          onUpdate={onUpdate}
        />

        <div className="ti-split-stack">
          <div className="ti-card ti-card--bank-sign">
            <div className="ti-bank-sign">
              <div className="ti-bank-sign__bank">
                <p className="ti-card-title">Bank Details</p>
                <div className="ti-card-body">
                  <p className="ti-bank-line">Account Name: {bank?.accountHolder || legal}</p>
                  <p className="ti-bank-line">Bank: {bank?.bankName || '—'}</p>
                  <p className="ti-bank-line">Branch: {bank?.branchName || '—'}</p>
                  <p className="ti-bank-line">Account No.: {bank?.accountNumber || '—'}</p>
                  <p className="ti-bank-line">IFSC: {bank?.ifscCode || '—'}</p>
                  <p className="ti-bank-note">{bankNote}</p>
                </div>
              </div>
              <div className="ti-bank-sign__sig">
                <p className="ti-card-title">Digital Signature</p>
                <div className="ti-card-body ti-card-body--bank-sig">
                  {(() => {
                    const clickSigned = isClickToSignSignature(signature);
                    const hasImage = Boolean(String(signature?.imageDataUrl || '').trim());
                    const orgSignatoryName = resolveClickToSignName({ signature });
                    const handleClickToSign = () => {
                      if (!editable || !onUpdate || !orgSignatoryName) return;
                      onUpdate(
                        'signature',
                        applyClickToSign(signature || {}, {
                          fullName: orgSignatoryName,
                          signedAt: new Date().toISOString(),
                        })
                      );
                    };
                    const handleClearSign = () => {
                      if (!editable || !onUpdate) return;
                      // Blank Digital Signature box (header only); keep name for re-sign.
                      onUpdate('signature', clearClickToSign(signature || {}));
                    };
                    return (
                      <div
                        className={`ti-signature ti-signature--in-card${
                          clickSigned ? ' ti-signature--click-to-sign' : ''
                        }${
                          !clickSigned && !hasImage ? ' ti-signature--blank' : ''
                        }`}
                      >
                        {clickSigned ? (
                          <>
                            <ClickToSignStamp
                              signatoryName={signature.signatoryName}
                              signedAt={signature.signedAt}
                            />
                            <span className="ti-signature-label">AUTHORISED SIGNATORY</span>
                          </>
                        ) : hasImage ? (
                          <img
                            src={signature.imageDataUrl}
                            alt="Digital signature"
                            className="ti-signature-img"
                          />
                        ) : null}
                        {editable ? (
                          clickSigned || hasImage ? (
                            <button
                              type="button"
                              className="ti-click-sign__action"
                              onClick={handleClearSign}
                            >
                              Clear signature
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="ti-click-sign__cta"
                                onClick={handleClickToSign}
                                disabled={!orgSignatoryName}
                                title={
                                  orgSignatoryName
                                    ? 'Sign with Organisation Master signatory name'
                                    : 'Set Signatory Name in Organisation Master first'
                                }
                              >
                                Click to Sign
                              </button>
                              {!orgSignatoryName ? (
                                <span className="ti-click-sign__hint">
                                  Set Signatory Name in Organisation Master
                                </span>
                              ) : null}
                            </>
                          )
                        ) : null}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          </div>

          <div className="ti-card ti-card--terms">
            <p className="ti-card-title">{paymentTermsTitle}</p>
            <div className="ti-card-body">
              <div className="ti-terms ti-terms--footer">
                {realTerms.map((term, index) => (
                  <p key={index} className="ti-terms-line">
                    {editable && showTermsEditor ? (
                      <>
                        <InlineField
                          aria-label={`Payment term ${index + 1}`}
                          value={term}
                          onChange={(v) => handleUpdateTerm(index, v)}
                          placeholder="Payment terms…"
                        />
                        <button
                          type="button"
                          className="ti-remove-term"
                          onClick={() => handleRemoveTerm(index)}
                          aria-label={`Remove term ${index + 1}`}
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      term || defaultTermFallback
                    )}
                  </p>
                ))}
                {editable && showTermsEditor ? (
                  <button type="button" className="ti-add-line ti-add-term" onClick={handleAddTerm}>
                    <Plus size={16} aria-hidden="true" />
                    Add term
                  </button>
                ) : null}
              </div>
              {declarationText ? <p className="ti-declaration">{declarationText}</p> : null}
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
