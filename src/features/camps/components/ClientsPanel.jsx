/**
 * Clients tab (Client Master) — company list only.
 *
 * Create / Edit open `ClientFormDrawer` (identity + billing + portal brand).
 * Biller Organisation stays on the Program Config form, not in this drawer.
 * The list and its row actions (Edit / Deactivate|Activate / Archive) are the standard `DataTable`.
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
 * those into `clientApi.list` query params and keeps the page controls in sync with
 * the server `pagination` envelope. Empty search clears the query string so the
 * list falls back to the default company page rather than an empty filter.
 */
import { useEffect, useState } from 'react';
import { Archive, Pencil, Power, PowerOff, Wrench } from 'lucide-react';
import FeedbackBanner from '../../../components/ui/FeedbackBanner.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../../components/ui/DeleteConfirmDialog.jsx';
import { clientApi } from '../campOpsApi.js';
import { trimString } from '../utils/trimInput';
import { DEFAULT_PAGE_SIZE } from '../constants/pagination';
import { campPager } from '../utils/pager.js';
import { ClientsFilters } from './ClientsFilters';
import DataTable, { CellActive, CellText } from '../../../components/ui/DataTable.jsx';
import { ClientFormDrawer } from './ClientFormDrawer.jsx';
import { FixOldRecordsDialog } from './FixOldRecordsDialog.jsx';

const CLIENT_COLUMNS = [
  { key: 'name', label: 'Client Name', width: '36%', render: (c) => <CellText strong>{c.name}</CellText> },
  { key: 'code', label: 'Code', render: (c) => <CellText code>{c.code}</CellText> },
  { key: 'gstin', label: 'GSTIN', width: '24%', render: (c) => <CellText code>{c.gstin}</CellText> },
  { key: 'status', label: 'Status', width: '12%', render: (c) => <CellActive active={c.isActive} /> },
];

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
  const [fixTarget, setFixTarget] = useState(null);
  const [notice, setNotice] = useState('');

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
      <FeedbackBanner variant="success">{notice}</FeedbackBanner>

      <DataTable
        label="Clients"
        columns={CLIENT_COLUMNS}
        rows={clients}
        loading={loading}
        rowName={(c) => c.name}
        actions={
          canUpdate || canDelete
            ? (c) => [
                canUpdate && { label: 'Edit', icon: Pencil, onClick: () => startEdit(c) },
                canUpdate && { label: 'Fix old records', icon: Wrench, onClick: () => setFixTarget(c) },
                canUpdate && {
                  label: c.isActive ? 'Deactivate' : 'Activate',
                  icon: c.isActive ? PowerOff : Power,
                  onClick: () => handleToggleStatus(c),
                },
                canDelete && { label: 'Archive', icon: Archive, danger: true, onClick: () => setArchiveTarget(c) },
              ]
            : undefined
        }
        empty={{
          title: 'No clients found',
          description: 'Add a Client to link program configurations.',
          action: canCreate ? (
            <button type="button" className="btn" onClick={startCreate}>
              New Client
            </button>
          ) : null,
        }}
        pagination={campPager(pagination, pageSize, (nextPage) => loadClients(nextPage, pageSize), (nextSize) => loadClients(1, nextSize))}
      />

      <ClientFormDrawer
        open={drawerOpen}
        client={drawerClient}
        onClose={closeDrawer}
        onSaved={(saved) => {
          setNotice(saved?.renamePropagation?.message || '');
          loadClients(page, pageSize);
        }}
        canWrite={drawerClient ? canUpdate : canCreate}
      />

      {fixTarget ? (
        <FixOldRecordsDialog
          client={fixTarget}
          canJoin={canDelete}
          onClose={() => setFixTarget(null)}
          onFixed={() => loadClients(page, pageSize)}
        />
      ) : null}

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