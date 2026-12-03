import { useCallback, useEffect, useMemo, useState } from 'react';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import Button from '../../components/ui/Button.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';
import FormShell from '../../components/ui/FormShell.jsx';
import { FormGrid, FormFieldSpan } from '../../components/ui/FormLayout.jsx';
import Input from '../../components/ui/Input.jsx';
import PaginationBar from '../../components/ui/PaginationBar.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import { api } from '../../shared/api.js';
import { useAuth } from '../../shared/auth.jsx';
import { formatDateTime } from '../../shared/dateFormat.js';
import { useDebouncedValue } from '../../shared/useDebouncedValue.js';

const emptyForm = {
  sourceUrl: '',
  destinationUrl: '',
  reason: '',
  expiresAt: '',
  isEnabled: true,
};

function toFormState(row) {
  return {
    sourceUrl: row.sourceUrl || '',
    destinationUrl: row.destinationUrl || '',
    reason: row.reason || '',
    expiresAt: row.expiresAt ? String(row.expiresAt).slice(0, 10) : '',
    isEnabled: row.isEnabled !== false,
  };
}

function statusLabel(row) {
  if (row.isEnabled === false) return 'Disabled';
  if (row.expiresAt && new Date(row.expiresAt).getTime() <= Date.now()) return 'Expired';
  return 'Active';
}

function statusTone(label) {
  if (label === 'Active') return 'tone-success';
  if (label === 'Expired') return 'tone-warning';
  return 'tone-neutral';
}

export default function SystemConfigurationPage({ embedded = false } = {}) {
  const { can, canDelete } = useAuth();
  const canRead = can('agreements:read') || can('agreements:write') || can('masters:read') || can('*');
  const canWrite = can('agreements:write') || can('*');
  const allowDelete = canDelete();

  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, 300);
  const [enabledFilter, setEnabledFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [meta, setMeta] = useState({ page: 1, limit: 25, total: 0, pages: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [toggleTarget, setToggleTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [historyRow, setHistoryRow] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const load = useCallback(() => {
    if (!canRead) return Promise.resolve();
    setLoading(true);
    setError('');
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      sort: '-updatedAt',
    });
    if (debouncedQ.trim()) params.set('q', debouncedQ.trim());
    if (enabledFilter === 'true' || enabledFilter === 'false') params.set('enabled', enabledFilter);
    return api(`/rerouter?${params}`)
      .then((r) => {
        setRows(r.data || []);
        setMeta(r.meta || { page, limit, total: 0, pages: 0 });
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [canRead, page, limit, debouncedQ, enabledFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setEditorOpen(true);
    setMsg('');
    setError('');
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm(toFormState(row));
    setEditorOpen(true);
    setMsg('');
    setError('');
  };

  const closeEditor = () => {
    if (saving) return;
    setEditorOpen(false);
    setEditing(null);
    setForm(emptyForm);
  };

  const saveRule = async (event) => {
    event.preventDefault();
    if (!canWrite) return;
    setSaving(true);
    setError('');
    setMsg('');
    const body = {
      sourceUrl: form.sourceUrl.trim(),
      destinationUrl: form.destinationUrl.trim(),
      reason: form.reason.trim(),
      expiresAt: form.expiresAt || null,
      isEnabled: Boolean(form.isEnabled),
    };
    try {
      if (editing?._id) {
        await api(`/rerouter/${editing._id}`, { method: 'PATCH', body });
        setMsg('Redirect updated.');
      } else {
        await api('/rerouter', { method: 'POST', body });
        setMsg('Redirect created.');
      }
      setEditorOpen(false);
      setEditing(null);
      setForm(emptyForm);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmToggle = async () => {
    if (!toggleTarget?._id) return;
    const row = toggleTarget;
    const enable = row.isEnabled === false;
    setToggleTarget(null);
    setBusyId(row._id);
    setError('');
    setMsg('');
    try {
      await api(`/rerouter/${row._id}/${enable ? 'enable' : 'disable'}`, {
        method: 'POST',
        body: {},
      });
      setMsg(enable ? 'Redirect enabled.' : 'Redirect disabled.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };

  const confirmDelete = async (reason) => {
    if (!deleteTarget?._id) return;
    const id = deleteTarget._id;
    setDeleteTarget(null);
    setBusyId(id);
    setError('');
    setMsg('');
    try {
      await api(`/rerouter/${id}`, {
        method: 'DELETE',
        body: deletionReasonBody(reason),
      });
      setMsg('Redirect removed.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };

  const openHistory = async (row) => {
    setHistoryRow(row);
    setHistoryData(null);
    setHistoryLoading(true);
    setError('');
    try {
      const res = await api(`/rerouter/${row._id}/history`);
      setHistoryData(res.data || null);
    } catch (e) {
      setError(e.message);
      setHistoryRow(null);
    } finally {
      setHistoryLoading(false);
    }
  };

  const editorTitle = editing ? 'Edit redirect' : 'Add redirect';
  const listCaption = useMemo(
    () => 'Map an existing client-facing URL to a working destination without changing the shared link.',
    [],
  );

  if (!canRead) {
    return <p className="muted">You do not have permission to view System Configuration.</p>;
  }

  return (
    <div className={embedded ? '' : 'card'}>
      {!embedded ? <h3 style={{ marginTop: 0 }}>System Configuration</h3> : null}

      <section className="master-section" aria-labelledby="rerouter-heading">
        <div className="master-section__head" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div>
            <h4 id="rerouter-heading" style={{ margin: '0 0 0.25rem' }}>Rerouter</h4>
            <p className="muted" style={{ margin: 0 }}>{listCaption}</p>
          </div>
          {canWrite ? (
            <Button type="button" variant="primary" onClick={openCreate}>
              Add redirect
            </Button>
          ) : null}
        </div>

        {(error || msg) && <FeedbackAlerts error={error} message={msg} />}

        <MasterFilterShell
          actions={
            <button className="btn secondary btn-compact" type="button" onClick={load} disabled={loading}>
              Refresh
            </button>
          }
        >
          <MasterSearchField
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search source, destination, or reason…"
            aria-label="Search redirects"
          />
          <AdaptiveSelect
            value={enabledFilter}
            onChange={(e) => {
              setEnabledFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="true">Enabled</option>
            <option value="false">Disabled</option>
          </AdaptiveSelect>
        </MasterFilterShell>

        <div className="card card--flush table-wrap">
          <table>
            <thead>
              <tr>
                <th>Source URL</th>
                <th>Destination</th>
                <th>Status</th>
                <th>Expires</th>
                <th>Hits</th>
                <th>Reason</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const label = statusLabel(row);
                return (
                  <tr key={row._id}>
                    <td>
                      <code className="mono-sm">{row.sourceUrl || row.sourceKey}</code>
                    </td>
                    <td>
                      <code className="mono-sm">{row.destinationUrl}</code>
                    </td>
                    <td>
                      <span className={`badge ${statusTone(label)}`}>{label}</span>
                    </td>
                    <td className="muted mono-sm">
                      {row.expiresAt ? formatDateTime(row.expiresAt) : '—'}
                    </td>
                    <td className="muted mono-sm">{Number(row.hitCount || 0)}</td>
                    <td className="muted">{row.reason || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn secondary btn-compact"
                          onClick={() => openHistory(row)}
                        >
                          History
                        </button>
                        {canWrite ? (
                          <>
                            <button
                              type="button"
                              className="btn secondary btn-compact"
                              disabled={busyId === row._id}
                              onClick={() => openEdit(row)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn secondary btn-compact"
                              disabled={busyId === row._id}
                              onClick={() => setToggleTarget(row)}
                            >
                              {row.isEnabled === false ? 'Enable' : 'Disable'}
                            </button>
                          </>
                        ) : null}
                        {allowDelete ? (
                          <button
                            type="button"
                            className="btn danger btn-compact"
                            disabled={busyId === row._id}
                            onClick={() => setDeleteTarget(row)}
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <PaginationBar
            page={meta.page || page}
            limit={limit}
            total={meta.total || 0}
            pages={meta.pages || 0}
            loading={loading}
            onPageChange={setPage}
            onLimitChange={(n) => {
              setLimit(n);
              setPage(1);
            }}
          />
          {!rows.length && !loading ? (
            <p className="muted" style={{ padding: '1rem' }}>
              No redirects yet. Add a mapping when a shared client link needs a new destination.
            </p>
          ) : null}
        </div>
      </section>

      <FormShell
        variant="modal"
        open={editorOpen}
        onClose={closeEditor}
        title={editorTitle}
        kicker="Rerouter"
        editing={Boolean(editing)}
        closeDisabled={saving}
        asForm
        formProps={{ onSubmit: saveRule }}
        panelClassName="modal-card--md"
        footer={(
          <>
            <Button type="button" variant="secondary" onClick={closeEditor} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving} disabled={!canWrite}>
              {editing ? 'Save changes' : 'Create redirect'}
            </Button>
          </>
        )}
      >
        <FormGrid columns={1} className="rerouter-form-grid">
          <FormFieldSpan span="full">
            <Input
              id="rerouter-source-url"
              label="Existing client URL"
              value={form.sourceUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, sourceUrl: e.target.value }))}
              placeholder="https://tylo.systems/c/old-token or /c/old-token"
              hint="The shared link clients already have — leave it unchanged."
              required
            />
          </FormFieldSpan>
          <FormFieldSpan span="full">
            <Input
              id="rerouter-destination-url"
              label="New destination"
              value={form.destinationUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, destinationUrl: e.target.value }))}
              placeholder="https://tylo.systems/c/new-token or /c/new-token"
              hint="Where that shared link should land now."
              required
            />
          </FormFieldSpan>
          <FormFieldSpan span="full">
            <div className="field">
              <label htmlFor="rerouter-reason">
                Reason for redirection
                <span className="field-required" aria-hidden="true"> *</span>
              </label>
              <textarea
                id="rerouter-reason"
                className="field-input"
                rows={3}
                value={form.reason}
                onChange={(e) => setForm((prev) => ({ ...prev, reason: e.target.value }))}
                placeholder="Why this shared link must land on a new destination"
                required
              />
            </div>
          </FormFieldSpan>
          <FormFieldSpan span="full">
            <div className="field">
              <DateInput
                label="Expiry (optional)"
                value={form.expiresAt}
                onChange={(value) => setForm((prev) => ({ ...prev, expiresAt: value }))}
              />
              <p className="muted" style={{ margin: '0.35rem 0 0', fontSize: '0.85rem' }}>
                After expiry the original URL stops redirecting until you edit or extend it.
              </p>
            </div>
          </FormFieldSpan>
          <FormFieldSpan span="full">
            <label
              htmlFor="rerouter-enabled"
              className="field"
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                marginBottom: 0,
              }}
            >
              <input
                id="rerouter-enabled"
                type="checkbox"
                checked={Boolean(form.isEnabled)}
                onChange={(e) => setForm((prev) => ({ ...prev, isEnabled: e.target.checked }))}
              />
              <span>Enabled</span>
            </label>
          </FormFieldSpan>
        </FormGrid>
      </FormShell>

      <FormShell
        variant="modal"
        open={Boolean(historyRow)}
        onClose={() => {
          setHistoryRow(null);
          setHistoryData(null);
        }}
        title="Redirect history"
        kicker={historyRow?.sourceUrl || historyRow?.sourceKey || 'Rerouter'}
        panelClassName="modal-card--lg"
        footer={(
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setHistoryRow(null);
              setHistoryData(null);
            }}
          >
            Close
          </Button>
        )}
      >
        {historyLoading ? <p className="muted">Loading history…</p> : null}
        {historyData ? (
          <FormGrid columns={1}>
            <FormFieldSpan span="full">
              <p className="muted" style={{ margin: 0 }}>
                Total hits: <strong>{Number(historyData.hitCount || 0)}</strong>
                {historyData.lastHitAt ? ` · Last hit ${formatDateTime(historyData.lastHitAt)}` : ''}
              </p>
            </FormFieldSpan>

            <FormFieldSpan span="full">
              <h5 style={{ margin: '0 0 0.5rem' }}>Configuration changes</h5>
              <div className="card card--flush table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Action</th>
                      <th>By</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(historyData.changeHistory || []).map((entry, idx) => (
                      <tr key={`chg-${entry.at}-${idx}`}>
                        <td className="muted mono-sm">{entry.at ? formatDateTime(entry.at) : '—'}</td>
                        <td>{entry.action}</td>
                        <td className="muted">{entry.actorEmail || '—'}</td>
                        <td className="muted">{entry.reason || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!(historyData.changeHistory || []).length ? (
                  <p className="muted" style={{ padding: '0.75rem' }}>No configuration changes recorded.</p>
                ) : null}
              </div>
            </FormFieldSpan>

            <FormFieldSpan span="full">
              <h5 style={{ margin: '0 0 0.5rem' }}>Redirect hits</h5>
              <div className="card card--flush table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Request</th>
                      <th>Landed on</th>
                      <th>Hops</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(historyData.hitHistory || []).map((entry, idx) => (
                      <tr key={`hit-${entry.at}-${idx}`}>
                        <td className="muted mono-sm">{entry.at ? formatDateTime(entry.at) : '—'}</td>
                        <td><code className="mono-sm">{entry.requestPath || '—'}</code></td>
                        <td><code className="mono-sm">{entry.destination || '—'}</code></td>
                        <td className="muted mono-sm">{entry.hops || 1}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!(historyData.hitHistory || []).length ? (
                  <p className="muted" style={{ padding: '0.75rem' }}>No redirect hits yet.</p>
                ) : null}
              </div>
            </FormFieldSpan>
          </FormGrid>
        ) : null}
      </FormShell>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.isEnabled === false ? 'Enable redirect?' : 'Disable redirect?'}
        message={
          toggleTarget?.isEnabled === false
            ? `Enable redirection from ${toggleTarget?.sourceUrl || ''} to ${toggleTarget?.destinationUrl || ''}?`
            : `Disable redirection from ${toggleTarget?.sourceUrl || ''}? The original shared link will no longer be rewritten.`
        }
        confirmLabel={toggleTarget?.isEnabled === false ? 'Enable' : 'Disable'}
        confirmVariant={toggleTarget?.isEnabled === false ? 'primary' : 'danger'}
        onConfirm={confirmToggle}
        onCancel={() => setToggleTarget(null)}
      />

      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete redirect?"
        message={`Soft-delete the redirect for ${deleteTarget?.sourceUrl || 'this URL'}? A deletion remark is required for the audit trail.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
