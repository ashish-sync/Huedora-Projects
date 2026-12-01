import { useCallback, useEffect, useState } from 'react';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import Button from '../../../components/ui/Button.jsx';
import Input from '../../../components/ui/Input.jsx';
import { PageAlerts } from '../../../components/ui/FeedbackBanner.jsx';
import { EmptyState } from '../../../components/ui/PageShell.jsx';
import { campApi } from '../campOpsApi.js';
import { apiErrorMessage } from '../useCampOpsAuth.js';
import { apiFetch } from '../../../shared/api.js';
import { CampsFilters } from './CampsFilters.jsx';
import { Pagination } from './Pagination.jsx';
import { DEFAULT_PAGE_SIZE } from '../constants/pagination.js';
import { formatDateDDMMYYYY, formatDateTimeDDMMYYYY } from '../utils/dateFormat.js';
import { StatusBadge } from './DashboardWidgets.jsx';
import { NAV } from '../../../shared/labels.js';

function cellText(value) {
  const text = String(value || '').trim();
  return text || '—';
}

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

  const openRestore = (ids) => {
    setRestoreTarget({ ids: ids.map(String) });
    setRestoreReason('');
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

  const exportDeletedCsv = async () => {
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
      const list = Array.isArray(rows) ? rows : [];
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
  };

  const exportInventory = async () => {
    setError('');
    setMessage('Building full recovery inventory (may take a minute)…');
    try {
      const res = await apiFetch('/camp-ops/camps/recovery/inventory?format=csv');
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const text = await res.text();
      downloadTextFile('camp-recovery-inventory.csv', text);
      setMessage('Recovery inventory exported.');
    } catch (err) {
      setMessage('');
      setError(apiErrorMessage(err, 'Inventory export failed'));
    }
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

        <div className="bulk-bar camps-manage-bulk-bar">
          <span>{pagination?.total ?? deletedRows.length} deleted camp{(pagination?.total ?? deletedRows.length) === 1 ? '' : 's'}</span>
          <Button variant="secondary" type="button" size="compact" onClick={() => load(page, pageSize)} disabled={loading}>
            Refresh
          </Button>
          <Button variant="secondary" type="button" size="compact" onClick={exportDeletedCsv} disabled={exporting || loading}>
            Export
          </Button>
          <Button variant="secondary" type="button" size="compact" onClick={exportInventory} disabled={loading}>
            Export inventory
          </Button>
          {selected.length > 0 ? (
            <Button
              variant="primary"
              type="button"
              size="compact"
              onClick={() => openRestore(selected)}
            >
              Restore selected ({selected.length})
            </Button>
          ) : null}
        </div>

        {loading ? (
          <EmptyState title="Loading…" description={`Fetching ${NAV.CAMP_RECOVERY.toLowerCase()}.`} />
        ) : deletedRows.length === 0 ? (
          <EmptyState
            title={`No ${NAV.CAMP_RECOVERY.toLowerCase()}`}
            description="Soft-deleted camps appear here. Adjust search or date range, or restore from export inventory if needed."
          />
        ) : (
          <div className="table-scroll">
            <table className="camps-table">
              <thead>
                <tr>
                  <th className="checkbox-col">
                    <input
                      type="checkbox"
                      checked={selected.length === deletedRows.length && deletedRows.length > 0}
                      onChange={toggleSelectAll}
                      aria-label="Select all deleted camps"
                    />
                  </th>
                  <th className="col-client">Client Name</th>
                  <th>Camp ID</th>
                  <th className="col-division">Division / Therapy</th>
                  <th className="col-method">Method</th>
                  <th className="col-date">Camp Date</th>
                  <th className="col-status">Status</th>
                  <th className="col-date">Deleted</th>
                  <th>Reason</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {deletedRows.map((camp) => {
                  const id = campRowId(camp);
                  return (
                    <tr key={id}>
                      <td className="checkbox-col">
                        <input
                          type="checkbox"
                          checked={selected.includes(id)}
                          onChange={() => toggleSelect(id)}
                          aria-label={`Select ${camp.campId || id}`}
                        />
                      </td>
                      <td className="col-client">
                        <span className="camps-cell-client" title={camp.clientName || undefined}>
                          {cellText(camp.clientName)}
                        </span>
                      </td>
                      <td>{cellText(camp.campId)}</td>
                      <td className="col-division">{cellText(camp.campaignType)}</td>
                      <td className="col-method">{cellText(camp.campaignName)}</td>
                      <td className="col-date date-cell">{formatDateDDMMYYYY(camp.campDate) || '—'}</td>
                      <td className="col-status">
                        <StatusBadge status={camp.status} />
                      </td>
                      <td className="col-date date-cell">
                        {camp.deletedAt ? formatDateTimeDDMMYYYY(camp.deletedAt) || String(camp.deletedAt).slice(0, 19) : '—'}
                      </td>
                      <td title={camp.deletionReason || undefined}>{cellText(camp.deletionReason)}</td>
                      <td className="col-actions">
                        <Button
                          variant="primary"
                          type="button"
                          size="compact"
                          onClick={() => openRestore([id])}
                        >
                          Restore
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Pagination
        pagination={pagination}
        pageSize={pageSize}
        onPageChange={(nextPage) => load(nextPage, pageSize)}
        onPageSizeChange={(nextSize) => load(1, nextSize)}
        itemLabel="camps"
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
