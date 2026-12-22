import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, X } from 'lucide-react';
import { api } from '../../shared/api.js';
import { useAuth } from '../../shared/auth.jsx';
import { MODULE } from '../../shared/labels.js';
import PageShell from '../../components/ui/PageShell.jsx';
import Button from '../../components/ui/Button.jsx';
import FormShell from '../../components/ui/FormShell.jsx';
import LocationCascade from '../../components/ui/LocationCascade.jsx';
import PaginationBar from '../../components/ui/PaginationBar.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import MasterListHeader from '../../components/masters/MasterListHeader.jsx';
import './hqMaster.css';
import RowActions from '../../components/ui/RowActions.jsx';

const emptyForm = {
  code: '',
  name: '',
  isActive: true,
  cityIds: [],
  cityNames: [],
};

function cityLabel(id, name) {
  return name || id || '—';
}

function toCount(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export default function HqMasterPage({ embedded = false } = {}) {
  const auth = useAuth();
  const can = typeof auth?.can === 'function' ? auth.can : () => false;
  const canWrite = can('hq:master') || can('*');
  const canRead =
    canWrite
    || can('device-schedule:read')
    || can('masters:read')
    || can('camps:read')
    || can('assets:read')
    || can('*');

  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editId, setEditId] = useState(null);
  const [cityPick, setCityPick] = useState({});
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [listMeta, setListMeta] = useState({ page: 1, limit: 25, total: 0, pages: 0 });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const totalCount = toCount(listMeta.total);
  const listSubtitle = useMemo(() => {
    if (loading) return 'Loading…';
    return `${totalCount} Device base${totalCount === 1 ? '' : 's'}`;
  }, [loading, totalCount]);

  const load = useCallback(() => {
    if (!canRead) return Promise.resolve();
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (q) params.set('q', q);
    setLoading(true);
    return api(`/hq-masters?${params}`)
      .then((r) => {
        setRows(r.data || []);
        const meta = r.meta || {};
        setListMeta({
          page: toCount(meta.page) || page,
          limit: toCount(meta.limit) || limit,
          total: toCount(meta.total),
          pages: toCount(meta.pages),
        });
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [canRead, page, limit, q]);

  useEffect(() => {
    load();
  }, [load]);

  const closeDrawer = () => {
    if (saving) return;
    setDrawerOpen(false);
    setEditId(null);
    setForm(emptyForm);
    setCityPick({});
    setError('');
  };

  const startCreate = () => {
    setEditId(null);
    setForm(emptyForm);
    setCityPick({});
    setMsg('');
    setError('');
    setDrawerOpen(true);
  };

  const startEdit = (row) => {
    setEditId(row._id);
    setForm({
      code: row.code || '',
      name: row.name || '',
      isActive: row.isActive !== false,
      cityIds: Array.isArray(row.cityIds) ? [...row.cityIds] : [],
      cityNames: Array.isArray(row.cityNames) ? [...row.cityNames] : [],
    });
    setCityPick({});
    setMsg('');
    setError('');
    setDrawerOpen(true);
  };

  const addCity = () => {
    const cityId = String(cityPick.cityId || '').trim();
    const cityName = String(cityPick.city || '').trim();
    if (!cityId) {
      setError('Select a city to add to this HQ.');
      return;
    }
    if (form.cityIds.some((id) => String(id) === cityId)) {
      setError('City is already linked to this HQ.');
      return;
    }
    setForm((prev) => ({
      ...prev,
      cityIds: [...prev.cityIds, cityId],
      cityNames: [...prev.cityNames, cityName || cityId],
    }));
    setCityPick({});
    setError('');
  };

  const removeCity = (cityId) => {
    const idx = form.cityIds.findIndex((id) => String(id) === String(cityId));
    if (idx < 0) return;
    setForm((prev) => ({
      ...prev,
      cityIds: prev.cityIds.filter((_, i) => i !== idx),
      cityNames: prev.cityNames.filter((_, i) => i !== idx),
    }));
  };

  const save = async (e) => {
    e?.preventDefault?.();
    if (!canWrite) return;
    setError('');
    setMsg('');
    const code = String(form.code || '').trim().toUpperCase();
    const name = String(form.name || '').trim();
    if (!code || !name) {
      setError('HQ code and name are required.');
      return;
    }
    setSaving(true);
    try {
      const body = {
        code,
        name,
        cityIds: form.cityIds,
        cityNames: form.cityNames,
        isActive: form.isActive !== false,
      };
      if (editId) {
        const updated = await api(`/hq-masters/${editId}`, { method: 'PATCH', body });
        setMsg(`HQ updated.${updated?.meta?.renamePropagation?.message ? ` ${updated.meta.renamePropagation.message}` : ''}`);
      } else {
        await api('/hq-masters', { method: 'POST', body });
        setMsg('HQ created.');
      }
      setDrawerOpen(false);
      setEditId(null);
      setForm(emptyForm);
      setCityPick({});
      await load();
    } catch (err) {
      setError(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const body = (
    <div className="hq-master-page">
      {!canRead ? (
        <p className="muted">You do not have access to Device / HCW Base.</p>
      ) : (
        <>
          {msg ? <p className="ok-text">{msg}</p> : null}

          <section className="hq-master-list-card">
            <div className="hq-master-toolbar">
              <MasterListHeader
                title="Device / HCW Base"
                subtitle={`${listSubtitle} · device or custodial HCW location with covering cities (not Client Territory)`}
              />
              <div className="hq-master-toolbar__actions">
                <MasterSearchField
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search code or name…"
                />
                {canWrite ? (
                  <Button type="button" variant="primary" onClick={startCreate}>
                    <Plus size={16} aria-hidden="true" />
                    Add Device base
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Name</th>
                    <th>Cities</th>
                    <th>Status</th>
                    {canWrite ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={canWrite ? 5 : 4} className="muted">
                        No Device bases yet. Add a base, then link its covering cities.
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={row._id}>
                        <td><code>{row.code}</code></td>
                        <td>{row.name}</td>
                        <td>
                          {(row.cityNames || []).length
                            ? (row.cityNames || []).join(', ')
                            : (row.cityIds || []).length
                              ? `${row.cityIds.length} city(ies)`
                              : '—'}
                        </td>
                        <td>
                          <span
                            className={`hq-master-status ${
                              row.isActive === false ? 'is-inactive' : 'is-active'
                            }`}
                          >
                            {row.isActive === false ? 'Inactive' : 'Active'}
                          </span>
                        </td>
                        {canWrite ? (
                          <td>
                            <RowActions items={[{ label: 'Edit', icon: Pencil, onClick: () => startEdit(row) }]} />
                          </td>
                        ) : null}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={listMeta.page || page}
              pages={listMeta.pages || 1}
              limit={listMeta.limit || limit}
              total={totalCount}
              loading={loading}
              onPageChange={setPage}
              onLimitChange={(next) => {
                setLimit(next);
                setPage(1);
              }}
            />
          </section>

          <FormShell
            variant="wide-drawer"
            open={Boolean(drawerOpen && canWrite)}
            onClose={closeDrawer}
            title={editId ? (form.name || form.code || 'Edit Device base') : 'Add Device base'}
            kicker={editId ? 'Edit Device / HCW Base' : 'New Device / HCW Base'}
            editing={Boolean(editId)}
            labelledBy="hq-master-drawer-heading"
            closeDisabled={saving}
            asForm
            formProps={{ onSubmit: save, className: 'hq-master-drawer-form' }}
            className="hq-master-drawer"
            footer={(
              <>
                <Button
                  variant="secondary"
                  size="compact"
                  type="button"
                  onClick={closeDrawer}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="compact"
                  type="submit"
                  loading={saving}
                >
                  {editId ? 'Save changes' : 'Create HQ'}
                </Button>
              </>
            )}
          >
            {error ? (
              <div className="cd-drawer-error">
                <p className="form-error">{error}</p>
              </div>
            ) : null}

            <p className="hq-master-drawer-hint">
              Not a warehouse — used for device inventory geo and client location grants.
            </p>

            <section className="hq-master-drawer-section">
              <h4 className="hq-master-drawer-section__title">HQ details</h4>
              <div className="hq-master-drawer-fields">
                <label className="field">
                  <span>Code *</span>
                  <input
                    className="field-input"
                    value={form.code}
                    onChange={(e) => setForm((prev) => ({
                      ...prev,
                      code: e.target.value.toUpperCase(),
                    }))}
                    disabled={Boolean(editId) || saving}
                    placeholder="e.g. DEL"
                    required
                  />
                </label>
                <label className="field">
                  <span>Name *</span>
                  <input
                    className="field-input"
                    value={form.name}
                    onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                    disabled={saving}
                    placeholder="e.g. Delhi HQ"
                    required
                  />
                </label>
                <label className="hq-master-active">
                  <input
                    type="checkbox"
                    checked={form.isActive !== false}
                    disabled={saving}
                    onChange={(e) => setForm((prev) => ({ ...prev, isActive: e.target.checked }))}
                  />
                  Active
                </label>
              </div>
            </section>

            <section className="hq-master-drawer-section">
              <div className="hq-master-cities__head">
                <h4 className="hq-master-drawer-section__title">Covering cities</h4>
                <span className="meta-text">
                  {form.cityIds.length
                    ? `${form.cityIds.length} linked`
                    : 'Optional — add cities this HQ serves'}
                </span>
              </div>

              <div className="hq-master-chips">
                {form.cityIds.length === 0 ? (
                  <span className="muted">No cities linked yet.</span>
                ) : (
                  form.cityIds.map((id, idx) => (
                    <button
                      key={id}
                      type="button"
                      className="hq-master-chip"
                      onClick={() => removeCity(id)}
                      title="Remove city"
                      disabled={saving}
                    >
                      {cityLabel(id, form.cityNames[idx])}
                      <X size={12} aria-hidden="true" />
                    </button>
                  ))
                )}
              </div>

              <div className="hq-master-drawer-city-picker">
                <LocationCascade
                  value={cityPick}
                  onChange={setCityPick}
                  showDistrict
                  showCity
                  showPin={false}
                  showZone={false}
                  disabled={saving}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="compact"
                  onClick={addCity}
                  disabled={saving}
                >
                  <Plus size={16} aria-hidden="true" />
                  Add city
                </Button>
              </div>
            </section>
          </FormShell>
        </>
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <PageShell
      breadcrumbs={[
        { to: '/', label: MODULE.HOME },
        { to: '/master-one', label: MODULE.MASTER_DATA },
        { label: 'Device / HCW Base' },
      ]}
      title="Device / HCW Base"
    >
      {body}
    </PageShell>
  );
}
