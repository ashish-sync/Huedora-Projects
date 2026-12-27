import { useCallback, useEffect, useState } from 'react';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import Input from '../../../components/ui/Input.jsx';
import { PageAlerts } from '../../../components/ui/FeedbackBanner.jsx';
import DataTable, { CellText } from '../../../components/ui/DataTable.jsx';
import { campApi } from '../campOpsApi.js';
import { apiErrorMessage } from '../useCampOpsAuth.js';
import { useCampRecoveryActions } from '../CampRecoveryActionsContext.jsx';
import { CampsFilters } from './CampsFilters.jsx';
import { campPager } from '../utils/pager.js';
import { DEFAULT_PAGE_SIZE } from '../constants/pagination.js';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '../utils/dateFormat.js';
import { StatusBadge } from './DashboardWidgets.jsx';
import { NAV } from '../../../shared/labels.js';

const COLUMNS = [
  { key: 'client', label: 'Client Name', width: '16%', render: (c) => <CellText strong>{c.clientName}</CellText> },
  { key: 'id', label: 'Camp ID', render: (c) => <CellText code>{c.campId}</CellText> },
  { key: 'division', label: 'Division / Therapy', width: '14%', render: (c) => <CellText>{c.campaignType}</CellText> },
  { key: 'method', label: 'Method', render: (c) => <CellText>{c.campaignName}</CellText> },
  { key: 'date', label: 'Camp Date', render: (c) => <CellText>{formatDateDDMMYYYY(c.campDate)}</CellText> },
  { key: 'status', label: 'Status', render: (c) => <StatusBadge status={c.status} /> },
  {
    key: 'deleted',
    label: 'Deleted',
    width: '13%',
    render: (c) => (
      <CellText>
        {c.deletedAt ? formatDateTimeDDMMYYYY(c.deletedAt) || String(c.deletedAt).slice(0, 19) : ''}
      </CellText>
    ),
  },
  { key: 'reason', label: 'Reason', width: '17%', render: (c) => <CellText>{c.deletionReason}</CellText> },
];

function campRowId(camp) {
  return String(camp?._id || camp?.id || '');
}

function downloadTextFile(filename, text, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toCsvValue(value) {
  const raw = value == null ? '' : String(value);
  if (/[",\n\r]/.test(raw)) return `"${raw.replace(/"/g, '""')}"`;
  return raw;
}

/**
 * Admin-only Deleted Camps screen for Camp One.
 * Manage-style table with search, date range, export, and restore actions.
 */
export function CampRecoveryPanel({ enabled = false, standalone = true, onRestored }) {
  const { setRecoveryActions, clearRecoveryActions } = useCampRecoveryActions();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [deletedRows, setDeletedRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selected, setSelected] = useState([]);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoreReason, setRestoreReason] = useState('');
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async (nextPage = page, nextLimit = pageSize, overrides = {}) => {
    if (!enabled) return;
    const nextSearch = overrides.search ?? search;
    const nextFrom = overrides.dateFrom ?? dateFrom;
    const nextTo = overrides.dateTo ?? dateTo;
    setLoading(true);
    setError('');
    try {
      const deletedRes = await campApi.list({
        deleted: '1',
        limit: nextLimit,
        page: nextPage,
        search: String(nextSearch || '').trim() || undefined,
        dateFrom: nextFrom || undefined,
        dateTo: nextTo || undefined,
      });
      const deletedBody = deletedRes?.data;
      const rows = deletedBody?.data || deletedBody?.rows || deletedBody || [];
      setDeletedRows(Array.isArray(rows) ? rows : []);
      setPagination(deletedBody?.pagination || null);
      setPage(nextPage);
      setPageSize(nextLimit);
      setSelected([]);
    } catch (err) {
      setDeletedRows([]);
      setPagination(null);
      setError(apiErrorMessage(err, 'Failed to load deleted camps'));
    } finally {
      setLoading(false);
    }
  }, [enabled, page, pageSize, search, dateFrom, dateTo]);

  useEffect(() => {
    if (!enabled) return undefined;
    load(1, pageSize);
    // Initial / filter identity load only — intentional.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  const openRestore = useCallback((ids) => {
    setRestoreTarget({ ids: ids.map(String) });
    setRestoreReason('');
  }, []);

  const exportDeletedCsv = useCallback(async () => {
    setExporting(true);
    setError('');
    setMessage('');
    try {
      const res = await campApi.list({
        deleted: '1',
        limit: 5000,
        page: 1,
        search: String(search || '').trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      const body = res?.data;
      const rows = body?.data || body?.rows || body || [];
      const all = Array.isArray(rows) ? rows : [];
      const list = selected.length ? all.filter((camp) => selected.includes(campRowId(camp))) : all;
      const header = [
        'Camp ID',
        'Client',
        'Division / Therapy',
        'Method',
        'Camp Date',
        'Status',
        'Deleted At',
        'Deletion Reason',
      ];
      const lines = [
        header.join(','),
        ...list.map((camp) => [
          camp.campId,
          camp.clientName,
          camp.campaignType,
          camp.campaignName,
          camp.campDate,
          camp.status,
          camp.deletedAt,
          camp.deletionReason,
        ].map(toCsvValue).join(',')),
      ];
      downloadTextFile('deleted-camps.csv', `${lines.join('\n')}\n`);
      setMessage(`Exported ${list.length} deleted camp(s).`);
    } catch (err) {
      setError(apiErrorMessage(err, 'Export failed'));
    } finally {
      setExporting(false);
    }
  }, [search, dateFrom, dateTo, selected]);

  useEffect(() => {
    if (!enabled) {
      clearRecoveryActions();
      return undefined;
    }
    setRecoveryActions({
      selectedCount: selected.length,
      exporting,
      loading,
      onExport: exportDeletedCsv,
      onRestore: () => openRestore(selected),
    });
    return () => clearRecoveryActions();
  }, [
    enabled,
    selected,
    exporting,
    loading,
    exportDeletedCsv,
    openRestore,
    setRecoveryActions,
    clearRecoveryActions,
  ]);

  if (!enabled) return null;

  const toggleSelect = (id) => {
    const key = String(id);
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key],
    );
  };

  const toggleSelectAll = () => {
    if (selected.length === deletedRows.length && deletedRows.length > 0) {
      setSelected([]);
      return;
    }
    setSelected(deletedRows.map((camp) => campRowId(camp)).filter(Boolean));
  };

  const confirmRestore = async () => {
    const reason = String(restoreReason || '').trim();
    if (!reason || !restoreTarget?.ids?.length) return;
    setConfirmLoading(true);
    setError('');
    setMessage('');
    try {
      if (restoreTarget.ids.length === 1) {
        await campApi.restore(restoreTarget.ids[0], { reason });
      } else {
        await campApi.restoreBatch({ ids: restoreTarget.ids, reason, dryRun: false });
      }
      setMessage(`Restored ${restoreTarget.ids.length} camp(s).`);
      setRestoreTarget(null);
      setSelected([]);
      await load(1, pageSize);
      onRestored?.();
    } catch (err) {
      setError(apiErrorMessage(err, 'Restore failed'));
    } finally {
      setConfirmLoading(false);
    }
  };

  const applyDateRange = (range = {}) => {
    const nextFrom = range.dateFrom ?? '';
    const nextTo = range.dateTo ?? '';
    setDateFrom(nextFrom);
    setDateTo(nextTo);
    load(1, pageSize, { dateFrom: nextFrom, dateTo: nextTo });
  };

  const handleSearch = () => {
    load(1, pageSize, { search });
  };

  const clearFilters = () => {
    setSearch('');
    setDateFrom('');
    setDateTo('');
    load(1, pageSize, { search: '', dateFrom: '', dateTo: '' });
  };

  const activeChips = [];
  if (String(search || '').trim()) {
    activeChips.push({
      key: 'search',
      label: `Search: ${String(search).trim()}`,
      onRemove: () => {
        setSearch('');
        load(1, pageSize, { search: '' });
      },
    });
  }
  if (dateFrom || dateTo) {
    activeChips.push({
      key: 'dates',
      label: `Dates: ${dateFrom || '…'} → ${dateTo || '…'}`,
      onRemove: () => applyDateRange({ dateFrom: '', dateTo: '' }),
    });
  }

  return (
    <>
      {(message || error) ? (
        <PageAlerts
          className="page-alerts--compact"
          items={[
            message && { variant: 'success', message },
            error && { variant: 'error', message: error },
          ].filter(Boolean)}
        />
      ) : null}

      <div className={`card card--flush table-wrap camps-manage-card camps-recovery-panel${standalone ? ' camps-recovery-panel--standalone' : ''}`}>
        <CampsFilters
          search={search}
          onSearchChange={setSearch}
          onSearchSubmit={handleSearch}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateFromChange={(value) => {
            setDateFrom(value);
            load(1, pageSize, { dateFrom: value, dateTo });
          }}
          onDateToChange={(value) => {
            setDateTo(value);
            load(1, pageSize, { dateFrom, dateTo: value });
          }}
          onQuickSelect={applyDateRange}
          onClearDates={() => applyDateRange({ dateFrom: '', dateTo: '' })}
          filterValue=""
          onFilterChange={() => {}}
          showStatusFilter={false}
          activeChips={activeChips}
          onClearAll={clearFilters}
        />

      </div>

      <DataTable
        label={NAV.CAMP_RECOVERY}
        columns={COLUMNS}
        rows={loading ? [] : deletedRows}
        rowKey={campRowId}
        loading={loading}
        minWidth={1000}
        rowName={(camp) => camp.campId || campRowId(camp)}
        selection={{ selected: new Set(selected), onToggle: toggleSelect, onToggleAll: toggleSelectAll }}
        empty={{
          title: `No ${NAV.CAMP_RECOVERY.toLowerCase()}`,
          description:
            'Soft-deleted camps appear here. Adjust search or date range, or restore from export inventory if needed.',
        }}
        pagination={campPager(
          pagination,
          pageSize,
          (nextPage) => load(nextPage, pageSize),
          (nextSize) => load(1, nextSize),
        )}
      />

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restore camp(s)"
        message="Restored camps keep their original Camp ID, documents, and financial fields. Soft-delete history is retained in audit."
        confirmLabel="Restore"
        confirmVariant="primary"
        loading={confirmLoading}
        onCancel={() => (!confirmLoading ? setRestoreTarget(null) : null)}
        onConfirm={confirmRestore}
      >
        <label className="field">
          <span className="field-label">Reason (required)</span>
          <Input
            value={restoreReason}
            onChange={(e) => setRestoreReason(e.target.value)}
            placeholder="Why are these camps being restored?"
            disabled={confirmLoading}
          />
        </label>
      </ConfirmDialog>
    </>
  );
}
