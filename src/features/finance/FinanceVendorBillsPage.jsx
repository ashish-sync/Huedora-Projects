import { Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import DataTable, { CellStatus, CellText } from '../../components/ui/DataTable.jsx';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import { api, downloadExcel } from '../../shared/api.js';
import { useDebouncedValue } from '../../shared/useDebouncedValue.js';
import { formatDate } from '../../shared/dateFormat.js';
import { useAuth } from '../../shared/auth.jsx';
import { ACTION, NAV } from '../../shared/labels.js';
import {
  VENDOR_BILL_STATUSES,
  formatVendorBillMoney,
  vendorBillStatusLabel,
  vendorBillStatusTone,
} from './vendorBillConstants.js';
import './finance-commercial.css';

const COLUMNS = [
  {
    key: 'id',
    label: 'Bill ID',
    width: '12%',
    render: (row) => (
      <CellText strong>
        <Link to={`/finance-one/vendor-bills/${row._id}`}>{row.invoiceKey || '—'}</Link>
      </CellText>
    ),
  },
  { key: 'number', label: 'Bill #', width: '10%', render: (row) => <CellText>{row.billNumber || row.invoiceNumber || '—'}</CellText> },
  { key: 'vendor', label: 'Vendor', width: '15%', render: (row) => <CellText>{row.vendorName || '—'}</CellText> },
  { key: 'date', label: 'Bill date', width: '9%', render: (row) => formatDate(row.billDate || row.invoiceDate) || '—' },
  { key: 'due', label: 'Due', width: '9%', render: (row) => formatDate(row.dueDate) || '—' },
  {
    key: 'category',
    label: 'Category',
    width: '15%',
    render: (row) => <CellText>{[row.expenseCategory, row.expenseSubCategory].filter(Boolean).join(' · ') || '—'}</CellText>,
  },
  { key: 'total', label: 'Total', width: '9%', align: 'right', render: (row) => formatVendorBillMoney(row.totalAmount) },
  { key: 'balance', label: 'Balance', width: '8%', align: 'right', render: (row) => formatVendorBillMoney(row.balance) },
  {
    key: 'status',
    label: 'Status',
    width: '13%',
    render: (row) => (
      <CellStatus tone={vendorBillStatusTone(row.status)}>{row.statusLabel || vendorBillStatusLabel(row.status)}</CellStatus>
    ),
  },
];

export default function FinanceVendorBillsPage() {
  const { can } = useAuth();
  const canWrite = can('finance:write') || can('*');
  const navigate = useNavigate();

  const [rows, setRows] = useState([]);
  const [listMeta, setListMeta] = useState({ page: 1, limit: 25, total: 0, pages: 0 });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, 300);
  const [status, setStatus] = useState('');
  const [view, setView] = useState('active');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (debouncedQ.trim()) params.set('q', debouncedQ.trim());
      if (status) {
        params.set('status', status);
      } else if (view === 'archive') {
        params.set('archive', '1');
      } else if (view === 'payable') {
        params.set('payable', '1');
      } else if (view === 'active') {
        params.set('active', '1');
      }
      const res = await api(`/finance/vendor-bills?${params}`);
      setRows(res.data || []);
      setListMeta(res.meta || { page, limit, total: 0, pages: 0 });
    } catch (err) {
      setError(err.message || 'Could not load vendor bills');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, debouncedQ, status, view]);

  useEffect(() => {
    load();
  }, [load]);

  async function exportRows() {
    setExportBusy(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (status) params.set('status', status);
      else if (view === 'archive') params.set('archive', '1');
      else if (view === 'payable') params.set('payable', '1');
      else if (view === 'active') params.set('active', '1');
      const qs = params.toString();
      await downloadExcel(
        qs ? `/finance-one/vendor-bills/export?${qs}` : '/finance-one/vendor-bills/export',
        'Vendor_Bills.xlsx',
      );
    } catch (err) {
      setError(err.message || 'Export failed');
    } finally {
      setExportBusy(false);
    }
  }

  return (
    <div className="finance-hub">
      <section className="finance-hub-panel card finance-vendor-bills">
        <div className="finance-vendor-bills-toolbar">
          <div className="finance-docs-head finance-docs-head--embedded">
            <div>
              <h3 className="finance-docs-title">{NAV.VENDOR_BILLS}</h3>
            </div>
          </div>

          {error ? <FeedbackBanner variant="error">{error}</FeedbackBanner> : null}

          <MasterFilterShell
            className="finance-vendor-bills-filters"
            actions={
              <div className="finance-docs-actions">
                <button type="button" className="btn secondary btn-compact" disabled={exportBusy} onClick={exportRows}>
                  {exportBusy ? ACTION.EXPORTING : ACTION.DOWNLOAD_EXCEL}
                </button>
                {canWrite ? (
                  <button
                    type="button"
                    className="btn primary btn-compact"
                    onClick={() => navigate('/finance-one/vendor-bills/new')}
                  >
                    <Plus size={16} aria-hidden="true" />
                    New vendor bill
                  </button>
                ) : null}
              </div>
            }
          >
            <MasterSearchField
              value={q}
              onChange={(e) => {
                setPage(1);
                setQ(e.target.value);
              }}
              placeholder="Search bill #, vendor, category…"
            />
            <AdaptiveSelect
              value={view}
              onChange={(e) => {
                setPage(1);
                setStatus('');
                setView(e.target.value);
              }}
              aria-label="Bill view"
            >
              <option value="active">Active</option>
              <option value="payable">Ready to pay</option>
              <option value="archive">Paid / Archived</option>
              <option value="all">All</option>
            </AdaptiveSelect>
            <AdaptiveSelect
              value={status}
              onChange={(e) => {
                setPage(1);
                setStatus(e.target.value);
              }}
              aria-label="Status filter"
            >
              <option value="">All statuses</option>
              {VENDOR_BILL_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {vendorBillStatusLabel(value)}
                </option>
              ))}
            </AdaptiveSelect>
          </MasterFilterShell>
        </div>

        <DataTable
          label={NAV.VENDOR_BILLS}
          embedded
          minWidth={1120}
          columns={COLUMNS}
          rows={rows}
          loading={loading}
          empty={{ title: 'No vendor bills found.' }}
          pagination={{
            page: listMeta.page || page,
            pages: listMeta.pages || 1,
            limit: listMeta.limit || limit,
            total: listMeta.total || 0,
            onPageChange: setPage,
            onLimitChange: (next) => {
              setPage(1);
              setLimit(next);
            },
          }}
        />
      </section>
    </div>
  );
}
