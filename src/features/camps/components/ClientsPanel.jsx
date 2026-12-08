/**
 * Clients tab (Client Master) — company list only.
 *
 * Create / Edit open `ClientFormDrawer` (identity + billing + portal brand).
 * Biller Organisation stays on the Program Config form, not in this drawer.
 * Row Actions (Edit / Deactivate|Activate / Archive) live in the shared
 * `ClientMasterRowActions` ⋯ menu (same pattern as Program Configuration).
 *
 * Payload contracts are unchanged: list/search still use `clientApi`, and save
 * flows live in the drawer so this panel can stay a thin list + dialog shell.
 *
 * Drawer wiring:
 * - `drawerOpen` / `drawerClient` — null client means create; object means edit.
 * - `onSaved` reloads the current page so list columns (name, code, GSTIN, status)
 *   reflect company updates without a full remount.
 * - Archive still uses `DeleteConfirmDialog` with a required deletion reason.
 *
 * Intentionally extracted from the former inline form in this file so the list
 * and form shells can evolve independently without duplicating company CRUD.
 *
 * Filters + pagination: `ClientsFilters` owns search/page-size; this panel maps
 * those into `clientApi.list` query params and keeps `Pagination` in sync with
 * the server `pagination` envelope. Empty search clears the query string so the
 * list falls back to the default company page rather than an empty filter.
 */
import { useEffect, useState } from 'react';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../../components/ui/DeleteConfirmDialog.jsx';
import { clientApi } from '../campOpsApi.js';
import { trimString } from '../utils/trimInput';
import { Pagination } from './Pagination';
import { DEFAULT_PAGE_SIZE } from '../constants/pagination';
import { ClientsFilters } from './ClientsFilters';
import { EmptyState } from '../../../components/ui/PageShell.jsx';
import { ClientFormDrawer } from './ClientFormDrawer.jsx';
import { ClientMasterRowActions } from './ClientMasterRowActions.jsx';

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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerClient, setDrawerClient] = useState(null);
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
    setDrawerClient(null);
    setDrawerOpen(true);
  }

  function startEdit(client) {
    setDrawerClient(client);
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setDrawerClient(null);
  }

  async function handleToggleStatus(client) {
    try {
      await clientApi.update(client._id, { isActive: !client.isActive });
      await loadClients(page, pageSize);
    } catch (err) {
      setError(err?.message || 'Failed to update status');
    }
  }

  async function handleConfirmArchive(remark) {
    if (!archiveTarget) return;
    setArchiveBusy(true);
    try {
      await clientApi.remove(archiveTarget._id, deletionReasonBody(remark));
      setArchiveTarget(null);
      await loadClients(page, pageSize);
    } catch (err) {
      setError(err?.message || 'Failed to archive Client');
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
            <table className="clients-panel-table">
              <colgroup>
                <col className="cm-clients-col-name" />
                <col className="cm-clients-col-code" />
                <col className="cm-clients-col-gstin" />
                <col className="cm-clients-col-status" />
                {(canUpdate || canDelete) ? <col className="cm-clients-col-actions" /> : null}
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Client Name</th>
                  <th scope="col">Code</th>
                  <th scope="col">GSTIN</th>
                  <th scope="col">Status</th>
                  {(canUpdate || canDelete) && (
                    <th scope="col" className="inv-col-actions">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr key={client._id}>
                    <td title={client.name || undefined}><strong>{client.name}</strong></td>
                    <td className="mono-sm" title={client.code || undefined}>{client.code || '—'}</td>
                    <td className="mono-sm" title={client.gstin || undefined}>{client.gstin || '—'}</td>
                    <td>
                      <span className={`badge ${client.isActive ? 'tone-ok' : 'tone-neutral'}`}>
                        {client.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {(canUpdate || canDelete) && (
                      <td className="inv-col-actions">
                        <ClientMasterRowActions
                          ariaLabel="Client actions"
                          canEdit={canUpdate}
                          onEdit={() => startEdit(client)}
                          canToggleStatus={canUpdate}
                          statusActive={Boolean(client.isActive)}
                          onToggleStatus={() => handleToggleStatus(client)}
                          canArchive={canDelete}
                          onArchive={() => setArchiveTarget(client)}
                        />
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

      <ClientFormDrawer
        open={drawerOpen}
        client={drawerClient}
        onClose={closeDrawer}
        onSaved={() => loadClients(page, pageSize)}
        canWrite={drawerClient ? canUpdate : canCreate}
      />

      <DeleteConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive client"
        message={archiveTarget ? `Archive client “${archiveTarget.name}”?` : ''}
        confirmLabel="Archive"
        reasonLabel="Archive remark"
        reasonPlaceholder="Why is this being archived?"
        loading={archiveBusy}
        onConfirm={handleConfirmArchive}
        onCancel={() => {
          if (!archiveBusy) setArchiveTarget(null);
        }}
      />
    </div>
  );
}