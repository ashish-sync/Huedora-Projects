import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../shared/auth.jsx';
import { canManageOrganisationMaster } from '../builder/commercialApproval.js';
import ClientMasterRecipientPicker from '../builder/ClientMasterRecipientPicker.jsx';
import { MAX_DELIVERY_CHALLAN_LINE_ITEMS } from './deliveryChallanStorage.js';
import DocumentNumberField from '../builder/DocumentNumberField.jsx';
import { StdDateInput } from '../../../components/ui/StdDateTimeInputs.jsx';

function Section({ title, badge, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`ib-section${open ? ' is-open' : ''}`}>
      <button type="button" className="ib-section-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="ib-section-title">{title}</span>
        {badge != null ? <span className="ib-section-badge">{badge}</span> : null}
        <span className="ib-section-chevron" aria-hidden="true" />
      </button>
      {open ? <div className="ib-section-body">{children}</div> : null}
    </div>
  );
}

function Field({ label, children, span = 1 }) {
  return (
    <label className={`ib-field${span === 2 ? ' ib-field--span' : ''}`}>
      <span className="ib-field-label">{label}</span>
      {children}
    </label>
  );
}

const inputCls = 'ib-input';

export default function DeliveryChallanBuilderPanel({
  form,
  update,
  updateLine,
  addLine,
  removeLine,
  applyClientMasterRecipient,
  clearClientMasterRecipient,
  orgProfileId = '',
  issued = false,
}) {
  const { user } = useAuth();
  const canOrgMaster = canManageOrganisationMaster(user);
  const lines = form.lineItems || [];

  return (
    <div className="ib-panel-inner">
      <div className="ib-panel-intro">
        <p>
          Letterhead comes from{' '}
          {canOrgMaster ? (
            <Link to="/finance-one/organisation" className="ib-link">
              Organisation master
            </Link>
          ) : (
            'Organisation master'
          )}
          . Edit the document on the preview, or use the fields below.
        </p>
      </div>

      <Section title="Delivery challan" defaultOpen>
        <div className="ib-fields">
          <Field label="Delivery challan no.">
            <DocumentNumberField
              className={inputCls}
              value={form.invoice?.documentNumber || ''}
              onChange={(next) => update('invoice.documentNumber', next)}
              documentType="delivery_challan"
              documentCode={form.documentCode || form.company?.documentCode}
              issued={issued}
            />
          </Field>
          <Field label="Challan date">
            <StdDateInput
             
              className={inputCls}
              value={form.invoice?.issueDate || ''}
              onChange={(e) => update('invoice.issueDate', e.target.value)}
              readOnly={!issued}
              title={issued ? undefined : 'Set automatically on approval'}
            />
          </Field>
          <Field label="Dispatch date">
            <StdDateInput
             
              className={inputCls}
              value={form.invoice?.dispatchDate || ''}
              onChange={(e) => update('invoice.dispatchDate', e.target.value)}
            />
          </Field>
          <Field label="Expected delivery">
            <StdDateInput
             
              className={inputCls}
              value={form.invoice?.expectedDeliveryDate || ''}
              onChange={(e) => update('invoice.expectedDeliveryDate', e.target.value)}
            />
          </Field>
          <Field label="Purpose of movement" span={2}>
            <textarea
              className={inputCls}
              rows={3}
              value={form.purposeOfMovement || ''}
              onChange={(e) => update('purposeOfMovement', e.target.value)}
            />
          </Field>
        </div>
      </Section>

      <Section title="Deliver to" defaultOpen badge={form.deliverTo?.name ? 1 : 0}>
        <ClientMasterRecipientPicker
          value={form.clientMasterId || ''}
          orgProfileId={orgProfileId || form.orgProfileId || ''}
          onPick={(_row, patch) => applyClientMasterRecipient(patch)}
          onClear={() => clearClientMasterRecipient?.()}
        />
        <div className="ib-fields">
          <Field label="Recipient type">
            <input
              className={inputCls}
              value={form.deliverTo?.recipientType || ''}
              onChange={(e) => update('deliverTo.recipientType', e.target.value)}
            />
          </Field>
          <Field label="Name">
            <input
              className={inputCls}
              value={form.deliverTo?.name || ''}
              onChange={(e) => update('deliverTo.name', e.target.value)}
            />
          </Field>
          <Field label="Contact Name">
            <input
              className={inputCls}
              value={form.deliverTo?.contactPerson || ''}
              onChange={(e) => update('deliverTo.contactPerson', e.target.value)}
              placeholder="—"
            />
          </Field>
          <Field label="Company">
            <input
              className={inputCls}
              value={form.deliverTo?.company || ''}
              onChange={(e) => update('deliverTo.company', e.target.value)}
            />
          </Field>
          <Field label="Mobile">
            <input
              className={inputCls}
              value={form.deliverTo?.mobile || ''}
              onChange={(e) => update('deliverTo.mobile', e.target.value)}
            />
          </Field>
          <Field label="Address" span={2}>
            <textarea
              className={inputCls}
              rows={2}
              value={form.deliverTo?.address || ''}
              onChange={(e) => update('deliverTo.address', e.target.value)}
            />
          </Field>
        </div>
      </Section>

      <Section title="Courier" badge={form.courier?.name || form.courier?.awbNo ? 1 : 0}>
        <div className="ib-fields">
          <Field label="Courier name">
            <input
              className={inputCls}
              value={form.courier?.name || ''}
              onChange={(e) => update('courier.name', e.target.value)}
            />
          </Field>
          <Field label="AWB / Consignment no.">
            <input
              className={inputCls}
              value={form.courier?.awbNo || ''}
              onChange={(e) => update('courier.awbNo', e.target.value)}
            />
          </Field>
          <Field label="Mode">
            <input
              className={inputCls}
              value={form.courier?.mode || ''}
              onChange={(e) => update('courier.mode', e.target.value)}
              placeholder="Air / Surface"
            />
          </Field>
          <Field label="No. of packages">
            <input
              className={inputCls}
              value={form.courier?.packageCount ?? ''}
              onChange={(e) => update('courier.packageCount', e.target.value)}
            />
          </Field>
          <Field label="Origin city">
            <input
              className={inputCls}
              value={form.courier?.originCity || ''}
              onChange={(e) => update('courier.originCity', e.target.value)}
            />
          </Field>
          <Field label="Destination city">
            <input
              className={inputCls}
              value={form.courier?.destinationCity || ''}
              onChange={(e) => update('courier.destinationCity', e.target.value)}
            />
          </Field>
        </div>
      </Section>

      <Section title="Items" defaultOpen badge={lines.length}>
        {lines.map((line, index) => (
          <div key={index} className="ib-line-card">
            <div className="ib-line-card-head">
              <span>Item {index + 1}</span>
              {lines.length > 1 ? (
                <button type="button" className="ib-text-btn" onClick={() => removeLine(index)}>
                  Remove
                </button>
              ) : null}
            </div>
            <div className="ib-fields">
              <Field label="Asset ID">
                <input
                  className={inputCls}
                  value={line.assetId || ''}
                  onChange={(e) => updateLine(index, { assetId: e.target.value })}
                />
              </Field>
              <Field label="Qty">
                <input
                  className={inputCls}
                  value={line.qty ?? ''}
                  onChange={(e) => updateLine(index, { qty: e.target.value })}
                />
              </Field>
              <Field label="Description" span={2}>
                <textarea
                  className={inputCls}
                  rows={2}
                  value={line.description || ''}
                  onChange={(e) => {
                    const parts = String(e.target.value || '').split('\n').slice(0, 2);
                    updateLine(index, { description: parts.join('\n') });
                  }}
                  placeholder="Max 2 lines (Shift+Enter on preview)"
                />
              </Field>
              <Field label="Make">
                <input
                  className={inputCls}
                  value={line.make || ''}
                  onChange={(e) => updateLine(index, { make: e.target.value })}
                />
              </Field>
              <Field label="Model">
                <input
                  className={inputCls}
                  value={line.model || ''}
                  onChange={(e) => updateLine(index, { model: e.target.value })}
                />
              </Field>
              <Field label="Manufacturer serial no." span={2}>
                <input
                  className={inputCls}
                  value={line.manufacturerSerialNo || ''}
                  onChange={(e) => updateLine(index, { manufacturerSerialNo: e.target.value })}
                />
              </Field>
              <Field label="Accessories">
                <input
                  className={inputCls}
                  value={line.accessories || ''}
                  onChange={(e) => updateLine(index, { accessories: e.target.value })}
                />
              </Field>
              <Field label="Condition">
                <input
                  className={inputCls}
                  value={line.condition || ''}
                  onChange={(e) => updateLine(index, { condition: e.target.value })}
                />
              </Field>
              <Field label="Remarks" span={2}>
                <input
                  className={inputCls}
                  value={line.remarks || ''}
                  onChange={(e) => updateLine(index, { remarks: e.target.value })}
                />
              </Field>
            </div>
          </div>
        ))}
        {lines.length < MAX_DELIVERY_CHALLAN_LINE_ITEMS ? (
          <button type="button" className="ib-add-line" onClick={addLine}>
            <Plus size={16} aria-hidden="true" />
            Add item {lines.length >= MAX_DELIVERY_CHALLAN_LINE_ITEMS ? `(max ${MAX_DELIVERY_CHALLAN_LINE_ITEMS})` : ''}
          </button>
        ) : null}
      </Section>

      <Section title="Dispatch & acknowledgement">
        <div className="ib-fields">
          <Field label="Packed by">
            <input
              className={inputCls}
              value={form.dispatch?.packedBy || ''}
              onChange={(e) => update('dispatch.packedBy', e.target.value)}
            />
          </Field>
          <Field label="Checked by">
            <input
              className={inputCls}
              value={form.dispatch?.checkedBy || ''}
              onChange={(e) => update('dispatch.checkedBy', e.target.value)}
            />
          </Field>
          <Field label="Dispatched by">
            <input
              className={inputCls}
              value={form.dispatch?.dispatchedBy || ''}
              onChange={(e) => update('dispatch.dispatchedBy', e.target.value)}
            />
          </Field>
          <Field label="Received by">
            <input
              className={inputCls}
              value={form.acknowledgement?.receivedBy || ''}
              onChange={(e) => update('acknowledgement.receivedBy', e.target.value)}
            />
          </Field>
          <Field label="Received mobile">
            <input
              className={inputCls}
              inputMode="numeric"
              maxLength={10}
              value={form.acknowledgement?.receivedMobile || ''}
              onChange={(e) =>
                update(
                  'acknowledgement.receivedMobile',
                  String(e.target.value || '')
                    .replace(/\D/g, '')
                    .slice(0, 10)
                )
              }
              placeholder="10 digits"
            />
          </Field>
          <Field label="Condition on receipt">
            <input
              className={inputCls}
              value={form.acknowledgement?.conditionOnReceipt || ''}
              onChange={(e) => update('acknowledgement.conditionOnReceipt', e.target.value)}
            />
          </Field>
          <Field label="Received date">
            <StdDateInput
             
              className={inputCls}
              value={form.acknowledgement?.receivedDate || ''}
              onChange={(e) => update('acknowledgement.receivedDate', e.target.value)}
            />
          </Field>
        </div>
      </Section>
    </div>
  );
}
