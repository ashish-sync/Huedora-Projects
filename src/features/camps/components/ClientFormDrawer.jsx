import { useCallback, useEffect, useState } from 'react';
import FormShell from '../../../components/ui/FormShell.jsx';
import Button from '../../../components/ui/Button.jsx';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import { apiUrl } from '../../../shared/config.js';
import { clientApi } from '../campOpsApi.js';
import { trimFormStrings } from '../utils/trimInput';
import { ClientMasterStateSelect } from './ClientMasterStateSelect.jsx';

const emptyClient = {
  name: '',
  code: '',
  isActive: true,
  address: '',
  gstin: '',
  pan: '',
  stateName: '',
  stateCode: '',
  portalBrandImage: null,
};

const SECTIONS_CREATE = { identity: true, billing: true };
const SECTIONS_EDIT = { identity: true, billing: true };

function portalBrandPreviewSrc(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || raw.startsWith('blob:') || raw.startsWith('data:')) return raw;
  return apiUrl(raw);
}

/**
 * Stage-wise Client company form (Contact Directory pattern).
 */
export function ClientFormDrawer({
  open = false,
  client = null,
  onClose,
  onSaved,
  canWrite = true,
}) {
  const [form, setForm] = useState(emptyClient);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [brandBusy, setBrandBusy] = useState(false);
  const [pendingLogoFile, setPendingLogoFile] = useState(null);
  const [openSections, setOpenSections] = useState(SECTIONS_CREATE);

  useEffect(() => {
    if (!open) return;
    if (client?._id) {
      setEditingId(client._id);
      setForm({
        name: client.name || '',
        code: client.code || '',
        isActive: client.isActive !== false,
        address: client.address || '',
        gstin: client.gstin || '',
        pan: client.pan || '',
        stateName: client.stateName || '',
        stateCode: client.stateCode || '',
        portalBrandImage: client.portalBrandImage || null,
      });
      setOpenSections(SECTIONS_EDIT);
      setPendingLogoFile(null);
    } else {
      setEditingId('new');
      setForm(emptyClient);
      setOpenSections(SECTIONS_CREATE);
      setPendingLogoFile(null);
    }
    setError('');
  }, [open, client]);

  const toggleSection = useCallback((key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  function updateFormField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSave(e) {
    e?.preventDefault?.();
    if (!canWrite) return;
    const payload = trimFormStrings(form, ['name', 'code', 'address', 'gstin', 'pan', 'stateName', 'stateCode']);
    if (!payload.name) {
      setError('Client name is required');
      setOpenSections((prev) => ({ ...prev, identity: true }));
      return;
    }

    setSaving(true);
    setError('');
    try {
      const body = {
        name: payload.name,
        code: payload.code,
        isActive: form.isActive,
        billing: {
          address: payload.address || '',
          gstin: (payload.gstin || '').toUpperCase(),
          pan: (payload.pan || '').toUpperCase(),
          stateName: payload.stateName || '',
          stateCode: payload.stateCode || '',
        },
        address: payload.address || '',
        gstin: (payload.gstin || '').toUpperCase(),
        pan: (payload.pan || '').toUpperCase(),
        stateName: payload.stateName || '',
        stateCode: payload.stateCode || '',
      };
      let saved;
      const wasCreate = editingId === 'new';
      if (wasCreate) {
        const { data } = await clientApi.create(body);
        saved = data?.data || data;
        if (saved?._id) {
          setEditingId(saved._id);
          let brand = saved.portalBrandImage || null;
          if (pendingLogoFile) {
            try {
              const upload = await clientApi.uploadPortalBrandImage(saved._id, pendingLogoFile);
              const row = upload?.data?.data || upload?.data || upload;
              brand = row?.portalBrandImage || brand;
              setPendingLogoFile(null);
            } catch (uploadErr) {
              setError(uploadErr?.message || 'Client created, but brand image upload failed');
            }
          }
          setForm((prev) => ({
            ...prev,
            ...body,
            name: saved.name || body.name,
            code: saved.code || body.code,
            portalBrandImage: brand,
          }));
          saved = { ...saved, portalBrandImage: brand };
        }
      } else {
        const { data } = await clientApi.update(editingId, body);
        saved = data?.data || data;
        setForm((prev) => ({
          ...prev,
          address: saved?.address ?? body.address,
          gstin: saved?.gstin ?? body.gstin,
          pan: saved?.pan ?? body.pan,
          stateName: saved?.stateName ?? body.stateName,
          stateCode: saved?.stateCode ?? body.stateCode,
          portalBrandImage: saved?.portalBrandImage ?? prev.portalBrandImage,
        }));
      }
      onSaved?.(saved);
      if (!wasCreate) {
        onClose?.();
      }
    } catch (err) {
      setError(err?.message || 'Failed to save Client');
    } finally {
      setSaving(false);
    }
  }

  function handleLogoPick(file) {
    if (!file) return;
    if (!editingId || editingId === 'new') {
      setPendingLogoFile(file);
      return;
    }
    handleUploadBrand(file);
  }

  async function handleUploadBrand(file) {
    if (!file || !editingId || editingId === 'new') return;
    setBrandBusy(true);
    setError('');
    try {
      const { data } = await clientApi.uploadPortalBrandImage(editingId, file);
      const row = data?.data || data;
      setForm((prev) => ({ ...prev, portalBrandImage: row?.portalBrandImage || null }));
      setPendingLogoFile(null);
      onSaved?.(row);
    } catch (err) {
      setError(err?.message || 'Failed to upload brand image');
    } finally {
      setBrandBusy(false);
    }
  }

  async function handleDeleteBrand() {
    if (!editingId || editingId === 'new') return;
    setBrandBusy(true);
    setError('');
    try {
      const { data } = await clientApi.deletePortalBrandImage(editingId);
      const row = data?.data || data;
      setForm((prev) => ({ ...prev, portalBrandImage: null }));
      onSaved?.(row);
    } catch (err) {
      setError(err?.message || 'Failed to remove brand image');
    } finally {
      setBrandBusy(false);
    }
  }

  if (!open || !canWrite) return null;

  const persisted = editingId && editingId !== 'new';

  return (
    <FormShell
      variant="wide-drawer"
      open={open}
      onClose={onClose}
      title={persisted ? form.name || 'Edit Client' : 'New Client'}
      kicker={persisted ? 'Edit Client Company' : 'New Client Company'}
      editing={Boolean(persisted)}
      labelledBy="client-form-drawer-heading"
      asForm
      formProps={{ onSubmit: handleSave }}
      footer={(
        <>
          <Button variant="secondary" size="compact" type="button" onClick={onClose} disabled={saving || brandBusy}>
            {persisted ? 'Close' : 'Cancel'}
          </Button>
          <Button variant="primary" size="compact" type="submit" disabled={saving || brandBusy}>
            {saving ? 'Saving…' : persisted ? 'Save changes' : 'Create Client'}
          </Button>
        </>
      )}
    >
      {error ? (
        <div className="cd-drawer-error">
          <FeedbackBanner variant="error">{error}</FeedbackBanner>
        </div>
      ) : null}

      <p className="meta-text" style={{ marginTop: 0 }}>
        Brand image and billing &amp; tax are shared by every program under this Client.
      </p>

      <section
        className={`cd-form-section${openSections.identity ? ' is-open' : ' is-collapsed'}`}
        data-cd-section="identity"
      >
        <button
          type="button"
          className="cd-form-section-toggle"
          aria-expanded={Boolean(openSections.identity)}
          onClick={() => toggleSection('identity')}
        >
          <span className="cd-form-section-num">1</span>
          <h4 className="cd-section-title">Identity &amp; Logo</h4>
          <span className="cd-form-section-chevron" aria-hidden="true">
            {openSections.identity ? '▾' : '▸'}
          </span>
        </button>
        <div className="cd-form-section-body" hidden={!openSections.identity}>
          <div className="cd-form-grid client-form-drawer-row client-form-drawer-row--4">
            <div className="field">
              <label htmlFor="client-drawer-name">Client Name *</label>
              <input
                id="client-drawer-name"
                value={form.name}
                onChange={(e) => updateFormField('name', e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="client-drawer-code">Client Code</label>
              <input
                id="client-drawer-code"
                value={form.code}
                onChange={(e) => updateFormField('code', e.target.value)}
                placeholder="Auto-generated if empty"
              />
            </div>
            <div className="field">
              <label htmlFor="client-drawer-status">Status</label>
              <select
                id="client-drawer-status"
                className="tylo-select"
                value={form.isActive ? 'active' : 'inactive'}
                onChange={(e) => updateFormField('isActive', e.target.value === 'active')}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="field client-form-drawer-logo-field">
              <span className="client-form-drawer-logo-label" id="client-drawer-logo-label">
                Client logo
              </span>
              <div className="client-form-drawer-logo-controls" role="group" aria-labelledby="client-drawer-logo-label">
                {form.portalBrandImage?.url ? (
                  <img
                    className="client-form-drawer-logo-thumb"
                    src={portalBrandPreviewSrc(form.portalBrandImage.url)}
                    alt=""
                    width={36}
                    height={36}
                  />
                ) : null}
                <label
                  className="btn secondary btn-compact client-form-drawer-logo-btn"
                  htmlFor="client-drawer-logo"
                  title="Client One brand image"
                >
                  {brandBusy
                    ? 'Uploading…'
                    : pendingLogoFile || form.portalBrandImage?.url
                      ? 'Replace'
                      : 'Upload logo'}
                </label>
                <input
                  id="client-drawer-logo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  disabled={brandBusy}
                  className="client-form-drawer-logo-input"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) handleLogoPick(file);
                  }}
                />
                {pendingLogoFile ? (
                  <span className="meta-text client-form-drawer-logo-name" title={pendingLogoFile.name}>
                    {pendingLogoFile.name}
                  </span>
                ) : null}
                {persisted && form.portalBrandImage?.url ? (
                  <button
                    type="button"
                    className="btn secondary btn-compact"
                    disabled={brandBusy}
                    onClick={handleDeleteBrand}
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        className={`cd-form-section cd-form-section--last${openSections.billing ? ' is-open' : ' is-collapsed'}`}
        data-cd-section="billing"
      >
        <button
          type="button"
          className="cd-form-section-toggle"
          aria-expanded={Boolean(openSections.billing)}
          onClick={() => toggleSection('billing')}
        >
          <span className="cd-form-section-num">2</span>
          <h4 className="cd-section-title">Billing &amp; Tax Details</h4>
          <span className="cd-form-section-chevron" aria-hidden="true">
            {openSections.billing ? '▾' : '▸'}
          </span>
        </button>
        <div className="cd-form-section-body" hidden={!openSections.billing}>
          <div className="field client-form-drawer-address">
            <label htmlFor="client-drawer-address">Billing Address</label>
            <textarea
              id="client-drawer-address"
              rows={2}
              value={form.address}
              onChange={(e) => updateFormField('address', e.target.value)}
              placeholder="Registered / billing address for GST invoices"
            />
          </div>
          <div className="cd-form-grid client-form-drawer-row client-form-drawer-row--4">
            <div className="field">
              <label>State</label>
              <ClientMasterStateSelect
                stateName={form.stateName}
                stateCode={form.stateCode}
                onChange={({ stateName, stateCode }) => {
                  setForm((prev) => ({ ...prev, stateName, stateCode }));
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="client-drawer-state-code">State Code</label>
              <input
                id="client-drawer-state-code"
                value={form.stateCode}
                onChange={(e) => updateFormField('stateCode', e.target.value)}
                placeholder="27"
                maxLength={2}
              />
            </div>
            <div className="field">
              <label htmlFor="client-drawer-gstin">GSTIN</label>
              <input
                id="client-drawer-gstin"
                value={form.gstin}
                onChange={(e) => updateFormField('gstin', e.target.value.toUpperCase())}
                placeholder="15-character GSTIN"
                maxLength={15}
              />
            </div>
            <div className="field">
              <label htmlFor="client-drawer-pan">PAN</label>
              <input
                id="client-drawer-pan"
                value={form.pan}
                onChange={(e) => updateFormField('pan', e.target.value.toUpperCase())}
                placeholder="AAAAA0000A"
                maxLength={10}
              />
            </div>
          </div>
        </div>
      </section>
    </FormShell>
  );
}
