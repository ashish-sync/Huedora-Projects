import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, Pencil } from 'lucide-react';
import { useAuth } from './useCampOpsAuth.js';
import { clientMasterApi } from './campOpsApi.js';
import { trimString } from './utils/trimInput';
import { ClientsPanel } from './components/ClientsPanel';
import { ClientMasterProgramsFilters } from './components/ClientMasterProgramsFilters';
import { DEFAULT_PAGE_SIZE } from './constants/pagination';
import { campPager } from './utils/pager.js';
import DataTable, { CellActive, CellText } from '../../components/ui/DataTable.jsx';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';
import { MESSAGES, formatApiError } from '../../shared/messages.js';
import MasterExcelToolbar from '../../components/masters/MasterExcelToolbar.jsx';
import MasterListHeader from '../../components/masters/MasterListHeader.jsx';
import { masterExcelFor } from '../masters/masterExcelConfig.js';
import {
  clientMasterEditPath,
  clientMasterListPath,
  CLIENT_MASTER_NEW_PATH,
} from './clientMasterPaths.js';
import { formatPoMoney } from './utils/clientMasterPo.js';

function listPoBalanceLabel(record) {
  if (record?.poBalance == null || record.poBalance === '') return '-';
  const amount = Number(record.poBalance);
  if (!Number.isFinite(amount)) return '-';
  return formatPoMoney(amount);
}

function listPoBalanceTitle(record) {
  if (record?.poBalance == null || record.poBalance === '') return undefined;
  const total = Number(record.poTotalValue);
  const billed = Number(record.poBilledAmount);
  const remaining = Number(record.poBalance);
  if (![total, billed, remaining].every(Number.isFinite)) return listPoBalanceLabel(record);
  return `PO ${formatPoMoney(total)} − billed ${formatPoMoney(billed)} = remaining ${formatPoMoney(remaining)}`;
}

const PROGRAM_COLUMNS = [
  {
    key: 'client',
    label: 'Client',
    width: '22%',
    render: (r) => <CellText strong>{r.clientName}</CellText>,
  },
  { key: 'division', label: 'Division / Therapy', width: '17%', render: (r) => <CellText>{r.programName}</CellText> },
  { key: 'method', label: 'Method', render: (r) => <CellText>{r.campName}</CellText> },
  { key: 'spoc', label: 'SPOC', render: (r) => <CellText>{r.spocName}</CellText> },
  { key: 'spocNumber', label: 'SPOC Number', render: (r) => <CellText>{r.spocNumber}</CellText> },
  {
    key: 'po',
    label: 'PO Balance',
    align: 'right',
    render: (r) => <span title={listPoBalanceTitle(r)}>{listPoBalanceLabel(r)}</span>,
  },
  { key: 'status', label: 'Status', width: '9%', render: (r) => <CellActive active={r.isActive} /> },
];

export default function ClientMastersPage({ embedded = false } = {}) {
  const navigate = useNavigate();
  const { hasPermission, isSuperAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'clients' ? 'clients' : 'programs';
  const initialClientSearch = searchParams.get('search') || '';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [records, setRecords] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const excelConfig = masterExcelFor('client-masters');

  async function loadRecords(nextPage = page, nextPageSize = pageSize, searchValue = search) {
    setLoading(true);
    const trimmedSearch = trimString(searchValue);
    setSearch(trimmedSearch);
    try {
      const params = { page: nextPage, limit: nextPageSize };
      if (trimmedSearch) params.search = trimmedSearch;
      const { data } = await clientMasterApi.list(params);
      setRecords(Array.isArray(data?.data) ? data.data : []);
      setPagination(data?.pagination || null);
      setPage(nextPage);
      setPageSize(nextPageSize);
      setError('');
    } catch (err) {
      setError(formatApiError(err, MESSAGES.loadFailed('Client Master records')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const tab = searchParams.get('tab') === 'clients' ? 'clients' : 'programs';
    setActiveTab(tab);
  }, [searchParams]);

  function switchTab(tab) {
    setActiveTab(tab);
    const params = new URLSearchParams(searchParams);
    if (tab === 'clients') {
      params.set('tab', 'clients');
    } else {
      params.delete('tab');
      params.delete('search');
    }
    setSearchParams(params, { replace: true });
  }

  useEffect(() => {
    if (activeTab === 'programs') {
      loadRecords(1);
    }
  }, [activeTab]);

  function requestArchive(record) {
    if (!isSuperAdmin() || !record?._id) return;
    setArchiveTarget(record);
  }

  async function confirmArchive(deletionReason) {
    if (!archiveTarget?._id || !isSuperAdmin()) return;
    setArchiveBusy(true);
    try {
      await clientMasterApi.remove(archiveTarget._id, deletionReasonBody(deletionReason));
      setArchiveTarget(null);
      await loadRecords(page);
    } catch (err) {
      setError(formatApiError(err, MESSAGES.actionFailed('archive this record')));
    } finally {
      setArchiveBusy(false);
    }
  }

  function handleSearch() {
    setPage(1);
    loadRecords(1, pageSize);
  }

  function handlePageChange(nextPage) {
    loadRecords(nextPage, pageSize);
  }

  function handlePageSizeChange(nextPageSize) {
    setPage(1);
    loadRecords(1, nextPageSize);
  }

  function clearProgramFilters() {
    setSearch('');
    setPage(1);
    loadRecords(1, pageSize, '');
  }

  const programFilterChips = search
    ? [{
      key: 'search',
      label: `Search: ${search}`,
      onRemove: () => {
        setSearch('');
        setPage(1);
        loadRecords(1, pageSize, '');
      },
    }]
    : [];

  return (
    <div className="client-masters-page">
      <MasterListHeader
        title="Client Master"
        subtitle="Program configuration and client records for Camp One."
      />
      <div className="page-tabs" style={{ marginBottom: 'var(--space-3)' }} role="tablist" aria-label="Client Master views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'programs'}
          className={`page-tab${activeTab === 'programs' ? ' is-active' : ''}`}
          onClick={() => switchTab('programs')}
        >
          Program Configuration
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'clients'}
          className={`page-tab${activeTab === 'clients' ? ' is-active' : ''}`}
          onClick={() => switchTab('clients')}
        >
          Clients
        </button>
      </div>

      {activeTab === 'clients' ? (
        <ClientsPanel
          initialSearch={initialClientSearch}
          canCreate={hasPermission('clients:create')}
          canUpdate={hasPermission('clients:update')}
          canDelete={isSuperAdmin()}
        />
      ) : (
        <>
          <ClientMasterProgramsFilters
            search={search}
            onSearchChange={setSearch}
            onSearchSubmit={handleSearch}
            showCreateLink={hasPermission('client-masters:create')}
            activeChips={programFilterChips}
            onClearAll={clearProgramFilters}
            excelConfig={excelConfig}
            canImport={hasPermission('client-masters:create')}
            onImportComplete={() => loadRecords(page)}
            onError={(message) => setError(message)}
          />

          {error && (
            <div className="page-alerts">
          {error && <FeedbackBanner variant="error">{error}</FeedbackBanner>}
            </div>
          )}

          <DataTable
            label="Program configurations"
            columns={PROGRAM_COLUMNS}
            rows={records}
            loading={loading}
            minWidth={1000}
            rowName={(r) => [r.clientName, r.campName].filter(Boolean).join(' ')}
            actionsMenu
            actions={
              hasPermission('client-masters:update') || isSuperAdmin()
                ? (r) => [
                    hasPermission('client-masters:update') && {
                      label: 'Edit',
                      icon: Pencil,
                      onClick: () => navigate(clientMasterEditPath(r._id)),
                    },
                    isSuperAdmin() && { label: 'Archive', icon: Archive, danger: true, onClick: () => requestArchive(r) },
                  ]
                : undefined
            }
            empty={{
              title: 'No Client Master records',
              description: 'Create a program configuration to get started.',
              action: hasPermission('client-masters:create') ? (
                <Link to={CLIENT_MASTER_NEW_PATH} className="btn">
                  New Program Config
                </Link>
              ) : null,
            }}
            pagination={campPager(pagination, pageSize, handlePageChange, handlePageSizeChange)}
          />
        </>
      )}

      <DeleteConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive Client Master"
        message={
          archiveTarget
            ? `Archive “${archiveTarget.campName || archiveTarget.clientName || 'this record'}”?`
            : ''
        }
        confirmLabel="Archive"
        reasonLabel="Archive remark"
        reasonPlaceholder="Why is this being archived?"
        loading={archiveBusy}
        onConfirm={confirmArchive}
        onCancel={() => {
          if (!archiveBusy) setArchiveTarget(null);
        }}
      />
    </div>
  );
}
