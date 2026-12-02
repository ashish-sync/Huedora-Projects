import { useCallback, useRef, useState } from 'react';
import { formatMoney } from '../documentGenerator/formUi.jsx';
import TaxInvoicePreview from '../invoiceGenerator/TaxInvoicePreview.jsx';
import InvoiceBuilderPanel from './InvoiceBuilderPanel.jsx';
import InvoiceBuilderShell from './InvoiceBuilderShell.jsx';
import { useBuilderKeyboard } from './useBuilderKeyboard.js';
import { useInvoiceBuilder } from './useInvoiceBuilder.js';

export default function InvoiceBuilderPage() {
  const [panelOpen, setPanelOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const exportRef = useRef(null);
  const printRef = useRef(null);
  const {
    form,
    totals,
    saveState,
    savedAt,
    saveNow,
    update,
    updateLine,
    addLine,
    removeLine,
    updateTerm,
    addTerm,
    removeTerm,
    applyClientMasterRecipient,
    clearClientMasterRecipient,
    newInvoice,
    status,
    error,
    busyAction,
    readOnly,
    loadingDoc,
    docId,
    submitDocument,
    approveDocument,
    docMeta,
    rejectDocument,
    cancelDocument,
    issueDocument,
    orgList,
    orgProfileId,
    changeOrgProfileId,
    correctIssuedNumber,
  } = useInvoiceBuilder();

  const togglePanel = useCallback(() => setPanelOpen((v) => !v), []);
  const showShortcuts = useCallback(() => setShortcutsOpen(true), []);

  useBuilderKeyboard({
    onTogglePanel: togglePanel,
    onPrint: () => printRef.current?.(),
    onExportPdf: () => exportRef.current?.(),
    onNewInvoice: newInvoice,
    onShowShortcuts: showShortcuts,
  });

  return (
    <InvoiceBuilderShell
      docTypeLabel="Tax Invoice"
      newDocLabel="New"
      newDocShortcutLabel="New tax invoice"
      exportFilePrefix="tax-invoice"
      docNumber={form.invoice.documentNumber}
      status={status}
      grandTotal={formatMoney(totals?.grandTotal)}
      saveState={saveState}
      savedAt={savedAt}
      error={error}
      busyAction={busyAction}
      readOnly={readOnly}
      loadingDoc={loadingDoc}
      panelOpen={panelOpen}
      onTogglePanel={togglePanel}
      onSaveNow={saveNow}
      onSubmit={submitDocument}
      onApprove={approveDocument}
      docMeta={docMeta}
      orgList={orgList}
      orgProfileId={orgProfileId}
      onOrgProfileIdChange={changeOrgProfileId}
      onCorrectDocumentNumber={correctIssuedNumber}
      documentType="client_invoice"
      documentCode={form.documentCode || form.company?.documentCode}
      documentDate={form.invoice?.issueDate}
      onReject={rejectDocument}
      onCancel={cancelDocument}
      onIssue={issueDocument}
      onNewInvoice={newInvoice}
      shortcutsOpen={shortcutsOpen}
      onShortcutsClose={() => setShortcutsOpen(false)}
      onShowShortcuts={showShortcuts}
      exportRef={exportRef}
      printRef={printRef}
      panel={
        <InvoiceBuilderPanel
          form={form}
          totals={totals}
          update={update}
          updateLine={updateLine}
          addLine={addLine}
          removeLine={removeLine}
          updateTerm={updateTerm}
          addTerm={addTerm}
          removeTerm={removeTerm}
          applyClientMasterRecipient={applyClientMasterRecipient}
          clearClientMasterRecipient={clearClientMasterRecipient}
          orgProfileId={orgProfileId}
          docId={docId}
          issued={status === 'Issued' || status === 'Approved' || status === 'Cancelled'}
          documentType="client_invoice"
          panelConfig={{
            panelLayout: 'parties',
            docSectionTitle: 'Header',
            docNoLabel: 'Invoice no.',
            projectLabel: 'Project / Service Period',
            dateLabel: 'Invoice Date',
            dueLabel: 'Due Date',
            recipientTitle: 'Bill To',
            shipToTitle: 'Ship To',
            termsSectionTitle: 'Adjustments & terms',
            showOriginalInvoice: false,
            showPoFields: true,
            showShipTo: true,
            hideReverseCharge: true,
            hideReceiptVoucher: true,
          }}
        />
      }
    >
      {(previewRef) => (
        <TaxInvoicePreview
          form={form}
          previewRef={previewRef}
          editable={!readOnly}
          onUpdate={update}
          onUpdateLine={updateLine}
          onAddLine={addLine}
          onUpdateTerm={updateTerm}
          onAddTerm={addTerm}
          onRemoveTerm={removeTerm}
        />
      )}
    </InvoiceBuilderShell>
  );
}
