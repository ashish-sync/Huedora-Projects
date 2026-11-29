import { useEffect, useState } from 'react';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import AdaptiveSelect from '../../../components/ui/AdaptiveSelect.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../../components/ui/DeleteConfirmDialog.jsx';
import { apiUrl } from '../../../shared/config.js';
import { clientApi } from '../campOpsApi.js';
import { trimFormStrings, trimString } from '../utils/trimInput';
import { Pagination } from './Pagination';
import { DEFAULT_PAGE_SIZE } from '../constants/pagination';
import { ClientsFilters } from './ClientsFilters';
import { EmptyState } from '../../../components/ui/PageShell.jsx';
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

function portalBrandPreviewSrc(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || raw.startsWith('blob:') || raw.startsWith('data:')) return raw;
  return apiUrl(raw);
}

export function ClientsPanel({
  initialSearch = '',
  canCreate = false,
  canUpdate = false,
  canDelete = false,
}) {
  const [clients, setClients] = useState([]);
  const [search, setSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyClient);
  const [saving, setSaving] = useState(false);
  const [brandBusy, setBrandBusy] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);

  useEffect(() => {
    loadClients(1, pageSize, initialSearch);
  }, [initialSearch]);

  async function loadClients(nextPage = page, nextPageSize = pageSize, searchValue = search) {
    setLoading(true);
    const trimmedSearch = trimString(searchValue);
    setSearch(trimmedSearch);
    try {
      const params = { page: nextPage, limit: nextPageSize };
      if (trimmedSearch) params.search = trimmedSearch;
      const { data } = await clientApi.list(params);
      setClients(Array.isArray(data?.data) ? data.data : []);
      setPagination(data?.pagination || null);
      setPage(nextPage);
      setPageSize(nextPageSize);
      setError('');
    } catch (err) {
      setError(err?.message || 'Failed to load Clients');
    } finally {
      setLoading(false);
    }
  }

  function startCreate() {
    setEditingId('new');
    setForm(emptyClient);
  }

  function startEdit(client) {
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
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyClient);
  }

  function updateFormField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSave(e) {
    e.preventDefault();
    const payload = trimFormStrings(form, ['name', 'code', 'address', 'gstin', 'pan', 'stateName', 'stateCode']);
    if (!payload.name) {
      setError('Client name is required');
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
      if (editingId === 'new') {
        const { data } = await clientApi.create(body);
        const created = data?.data || data;
        if (created?._id) {
          setEditingId(created._id);
          setForm((prev) => ({
            ...prev,
            ...body,
            name: created.name || body.name,
            code: created.code || body.code,
            portalBrandImage: created.portalBrandImage || null,
          }));
        } else {
          cancelEdit();
        }
      } else {
        const { data } = await clientApi.update(editingId, body);
        const updated = data?.data || data;
        setForm((prev) => ({
          ...prev,
          address: updated?.address ?? body.address,
          gstin: updated?.gstin ?? body.gstin,
          pan: updated?.pan ?? body.pan,
          stateName: updated?.stateName ?? body.stateName,
          stateCode: updated?.stateCode ?? body.stateCode,
          portalBrandImage: updated?.portalBrandImage ?? prev.portalBrandImage,
        }));
      }
      await loadClients(page);
    } catch (err) {
      setError(err?.message || 'Failed to save Client');
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadBrand(file) {
    if (!file || !editingId || editingId === 'new') return;
    setBrandBusy(true);
    setError('');
    try {
      const { data } = await clientApi.uploadPortalBrandImage(editingId, file);
      const row = data?.data || data;
      setForm((prev) => ({ ...prev, portalBrandImage: row?.portalBrandImage || null }));
      await loadClients(page);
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
      await clientApi.deletePortalBrandImage(editingId);
      setForm((prev) => ({ ...prev, portalBrandImage: null }));
      await loadClients(page);
    } catch (err) {
      setError(err?.message || 'Failed to remove brand image');
    } finally {
      setBrandBusy(false);
    }
  }

  async function handleToggleStatus(client) {
    try {
      await clientApi.update(client._id, { isActive: !client.isActive });
      await loadClients(page);
    } catch (err) {
      setError(err?.message || 'Failed to update client status');
    }
  }

  async function confirmArchive(deletionReason) {
    if (!archiveTarget) return;
    setArchiveBusy(true);
    try {
      await clientApi.remove(archiveTarget._id, deletionReasonBody(deletionReason));
      setArchiveTarget(null);
      if (editingId === archiveTarget._id) cancelEdit();
      await loadClients(page);
    } catch (err) {
      setError(err?.message || 'Failed to archive client');
    } finally {
      setArchiveBusy(false);
    }
  }

  function handleSearchSubmit() {
    setPage(1);
    loadClients(1, pageSize);
  }

  function clearAllFilters() {
    setSearch('');
    setPage(1);
    loadClients(1, pageSize, '');
  }

  const activeChips = search
    ? [{
      key: 'search',
      label: `Search: ${search}`,
      onRemove: () => {
        setSearch('');
        setPage(1);
        loadClients(1, pageSize, '');
      },
    }]
    : [];

  return (
    <div>
      <ClientsFilters
        search={search}
        onSearchChange={setSearch}
        onSearchSubmit={handleSearchSubmit}
        canCreate={canCreate}
        onCreate={startCreate}
        activeChips={activeChips}
        onClearAll={clearAllFilters}
      />

      {error && <FeedbackBanner variant="error">{error}</FeedbackBanner>}

      {editingId && (
        <form className="card form-card" onSubmit={handleSave} style={{ marginBottom: 'var(--space-3)' }}>
          <h3 style={{ marginTop: 0 }}>{editingId === 'new' ? 'New Client' : 'Edit Client'}</h3>
          <p className="meta-text" style={{ marginTop: 0 }}>
            Brand image and billing &amp; tax are shared by every program under this Client.
          </p>

          <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' }}>
            <div className="field">
              <label htmlFor="client-form-name">Client Name *</label>
              <input
                id="client-form-name"
                value={form.name}
                onChange={(e) => updateFormField('name', e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="client-form-code">Client Code</label>
              <input
                id="client-form-code"
                value={form.code}
                onChange={(e) => updateFormField('code', e.target.value)}
                placeholder="Auto-generated if empty"
              />
            </div>
            <div className="field">
              <label htmlFor="client-form-status">Status</label>
              <AdaptiveSelect
                id="client-form-status"
                value={form.isActive ? 'active' : 'inactive'}
                onChange={(e) => updateFormField('isActive', e.target.value === 'active')}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </AdaptiveSelect>
            </div>
          </div>

          <h4 style={{ marginBottom: 'var(--space-2)' }}>Client One brand image</h4>
          <div className="field" style={{ marginBottom: 'var(--space-3)' }}>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={editingId === 'new' || brandBusy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) handleUploadBrand(file);
              }}
            />
            <small className="meta-text">
              {editingId === 'new'
                ? 'Save the Client first, then upload the brand image.'
                : 'PNG/JPG shown in the Client One portal header for all programs of this Client.'}
            </small>
            {form.portalBrandImage?.url ? (
              <div className="client-master-portal-brand-preview" style={{ marginTop: 'var(--space-2)' }}>
                <img
                  src={portalBrandPreviewSrc(form.portalBrandImage.url)}
                  alt={form.name || 'Portal brand'}
                  width={48}
                  height={48}
                />
                <span className="meta-text">{form.portalBrandImage.fileName || 'Uploaded'}</span>
                <button
                  type="button"
                  className="btn secondary btn-compact"
                  disabled={brandBusy}
                  onClick={handleDeleteBrand}
                >
                  Remove
                </button>
              </div>
            ) : null}
          </div>

          <h4 style={{ marginBottom: 'var(--space-2)' }}>Billing &amp; Tax Details</h4>
          <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' }}>
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor="client-form-address">Billing Address</label>
              <textarea
                id="client-form-address"
                rows={2}
                value={form.address}
                onChange={(e) => updateFormField('address', e.target.value)}
                placeholder="Registered / billing address for GST invoices"
              />
            </div>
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
              <label htmlFor="client-form-state-code">State Code</label>
              <input
                id="client-form-state-code"
                value={form.stateCode}
                onChange={(e) => updateFormField('stateCode', e.target.value)}
                placeholder="27"
                maxLength={2}
              />
            </div>
            <div className="field">
              <label htmlFor="client-form-gstin">GSTIN</label>
              <input
                id="client-form-gstin"
                value={form.gstin}
                onChange={(e) => updateFormField('gstin', e.target.value.toUpperCase())}
                placeholder="15-character GSTIN"
                maxLength={15}
              />
            </div>
            <div className="field">
              <label htmlFor="client-form-pan">PAN</label>
              <input
                id="client-form-pan"
                value={form.pan}
                onChange={(e) => updateFormField('pan', e.target.value.toUpperCase())}
                placeholder="AAAAA0000A"
                maxLength={10}
              />
            </div>
          </div>

          <div className="form-actions" style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end', marginTop: 'var(--space-3)' }}>
            <button type="button" className="btn secondary btn-compact" onClick={cancelEdit}>Cancel</button>
            <button type="submit" className="btn btn-compact" disabled={saving || brandBusy}>
              {saving ? 'Saving...' : 'Save Client'}
            </button>
          </div>
        </form>
      )}

      <div className="card card--flush table-wrap">
        {loading ? (
          <EmptyState title="Loading…" description="Fetching Clients." />
        ) : clients.length === 0 ? (
          <EmptyState
            title="No Clients found"
            description="Add a Client to link program configurations."
            action={canCreate ? (
              <button type="button" className="btn" onClick={startCreate}>New Client</button>
            ) : null}
          />
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Client Name</th>
                  <th>Code</th>
                  <th>GSTIN</th>
                  <th>Status</th>
                  {(canUpdate || canDelete) && <th className="inv-col-actions">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr key={client._id}>
                    <td><strong>{client.name}</strong></td>
                    <td className="mono-sm">{client.code || '—'}</td>
                    <td className="mono-sm">{client.gstin || '—'}</td>
                    <td>
                      <span className={`badge ${client.isActive ? 'tone-ok' : 'tone-neutral'}`}>
                        {client.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {(canUpdate || canDelete) && (
                      <td className="inv-col-actions">
                        <div className="actions" style={{ display: 'inline-flex', gap: 'var(--space-1)', justifyContent: 'flex-end' }}>
                          {canUpdate && (
                            <>
                              <button type="button" className="btn secondary btn-compact" onClick={() => startEdit(client)}>
                                Edit
                              </button>
                              <button type="button" className="btn secondary btn-compact" onClick={() => handleToggleStatus(client)}>
                                {client.isActive ? 'Deactivate' : 'Activate'}
                              </button>
                            </>
                          )}
                          {canDelete && (
                            <button type="button" className="btn danger btn-compact" onClick={() => setArchiveTarget(client)}>
                              Archive
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Pagination
        pagination={pagination}
        pageSize={pageSize}
        onPageChange={(nextPage) => loadClients(nextPage, pageSize)}
        onPageSizeChange={(nextPageSize) => { setPage(1); loadClients(1, nextPageSize); }}
        itemLabel="clients"
      />

      <DeleteConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive client"
        message={archiveTarget ? `Archive client “${archiveTarget.name}”?` : ''}
        confirmLabel="Archive"
        reasonLabel="Archive remark"
        reasonPlaceholder="Why is this being archived?"
        loading={archiveBusy}
        onCancel={() => { if (!archiveBusy) setArchiveTarget(null); }}
        onConfirm={confirmArchive}
      />
    </div>
  );
}
