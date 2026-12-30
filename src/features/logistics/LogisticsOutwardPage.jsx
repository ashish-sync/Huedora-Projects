import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, MapPin, PackageCheck, Pencil, Plane, Plus, Trash2, Truck, Undo2 } from 'lucide-react';
import RowActions from '../../components/ui/RowActions.jsx';
import { FeedbackAlerts } from '../../components/ui/FeedbackBanner.jsx';
import { Link } from 'react-router-dom';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import PaginationBar from '../../components/ui/PaginationBar.jsx';
import { api, downloadExcel } from '../../shared/api.js';
import { fetchDirectoryPeople, personOptionLabel } from '../../shared/contactsApi.js';
import { productAssetName, productOptionLabel } from '../../shared/productMasterLabel.js';
import { formatDate, formatDateTime } from '../../shared/dateFormat.js';
import { useAuth } from '../../shared/auth.jsx';
import { useDebouncedValue } from '../../shared/useDebouncedValue.js';
import MasterFilterShell from '../../components/masters/MasterFilterShell.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';
import {
  FALLBACK_CAT_DEFAULTS,
  FALLBACK_DELIVERY,
  FALLBACK_PRODUCT,
  Field,
  FIXED_POD_ORIGIN,
  applyFixedPodOrigin,
  fixedPodPartyFields,
  buildPodContentType,
  mapPodCourierType,
  mapPodServiceType,
  GOODS_ISSUE_KINDS,
  ISSUE_PRIORITIES,
  PACKAGE_STATUSES,
  GOODS_ISSUE_STATUS_FILTERS,
  applicableWeightKg,
  emptyTxnForm,
  formatWeightKg,
  mapDeliveryMode,
  nowLocal,
  resolveProductType,
  volumetricWeightKg,
} from './logisticsTxnShared.jsx';
import { quoteCourierRateCard } from './courierRateCard.js';
import PreparePackageItems from './PreparePackageItems.jsx';
import {
  batchOptionsFromLots,
  expiryOptionsFromLots,
  lineBatchOrSerial,
  lineNeedsBatch,
  lineNeedsSerial,
  lineTrackingMeta,
  normalizeStockLots,
  pickBatchFromLots,
  pickExpiryFromLots,
  serialOptionsFromLots,
} from './stockLots.js';
import { StdDateInput } from '../../components/ui/StdDateTimeInputs.jsx';

function normalizeIssueKind(raw) {
  const v = String(raw || '').trim();
  if (v === 'Goods Issue' || v === 'Dispatch' || v === 'Delivery') return 'Fresh Dispatch';
  return v || 'Fresh Dispatch';
}

function needsFromContact(kind) {
  const k = normalizeIssueKind(kind);
  return k === 'Inter Transfer' || k === 'Recall / Pickup';
}

function needsToContact(kind) {
  const k = normalizeIssueKind(kind);
  // Fresh Dispatch: recipient only; Recall + Inter Transfer: sender and recipient
  return (
    k === 'Fresh Dispatch' || k === 'Inter Transfer' || k === 'Recall / Pickup'
  );
}

function entryTypeForKind(kind) {
  return normalizeIssueKind(kind) === 'Recall / Pickup' ? 'Return' : 'Outward';
}

function emptyIssueProduct() {
  return {
    productType: '',
    productId: '',
    productName: '',
    qty: '1',
    trackingKind: 'None',
    expiryApplicable: false,
    serialNumber: '',
    batchNumber: '',
    expiryDate: '',
  };
}

function todayLocalDate() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function contactNumber(contact) {
  return contact?.contact || contact?.mobile || '';
}

function uniqueSorted(values) {
  return [...new Set(values.map((v) => String(v || '').trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );
}

function contactSnapshot(contact, prefix) {
  return {
    [`${prefix}ContactId`]: contact?._id ? String(contact._id) : '',
    [`${prefix}Name`]: contact?.name || '',
    [`${prefix}Number`]: contactNumber(contact),
    [`${prefix}Address`]: contact?.address || '',
    [`${prefix}PinCode`]: contact?.pinCode || '',
    [`${prefix}City`]: contact?.city || '',
    [`${prefix}State`]: contact?.state || '',
  };
}

function emptyContactPrefix(prefix) {
  return {
    [`${prefix}ContactId`]: '',
    [`${prefix}Name`]: '',
    [`${prefix}Number`]: '',
    [`${prefix}Address`]: '',
    [`${prefix}PinCode`]: '',
    [`${prefix}City`]: '',
    [`${prefix}State`]: '',
  };
}

function partyFromRequest(req, prefix) {
  const contact = req?.[`${prefix}ContactId`];
  const contactObj = contact && typeof contact === 'object' ? contact : null;
  return {
    [`${prefix}ContactId`]: refId(req?.[`${prefix}ContactId`]),
    [`${prefix}Name`]:
      req?.[`${prefix}Name`] || contactObj?.name || '',
    [`${prefix}Number`]:
      req?.[`${prefix}Number`] ||
      contactObj?.contact ||
      contactObj?.mobile ||
      '',
    [`${prefix}Address`]:
      req?.[`${prefix}Address`] || contactObj?.address || '',
    [`${prefix}PinCode`]:
      req?.[`${prefix}PinCode`] || contactObj?.pinCode || '',
    [`${prefix}City`]:
      req?.[`${prefix}City`] || contactObj?.city || '',
    [`${prefix}State`]:
      req?.[`${prefix}State`] || contactObj?.state || '',
  };
}

function syncRecipientAliases(fields) {
  return {
    ...fields,
    contactId: fields.toContactId || '',
    recipientName: fields.toName || '',
    number: fields.toNumber || '',
    city: fields.toCity || '',
    state: fields.toState || '',
  };
}

/** Contact Directory picker with name, number, address, pin, city, state */
function DirectoryPartyFields({ label, prefix, contacts, form, setForm }) {
  const idKey = `${prefix}ContactId`;
  const fields = [
    { suffix: 'Name', label: 'Name', value: (c) => c.name || '' },
    { suffix: 'Number', label: 'Number', value: contactNumber },
    { suffix: 'PinCode', label: 'Pin code', value: (c) => c.pinCode || '' },
    { suffix: 'Address', label: 'Address Line 1', value: (c) => c.address || '' },
    { suffix: 'City', label: 'City', value: (c) => c.city || '' },
    { suffix: 'State', label: 'State', value: (c) => c.state || '' },
  ];

  const matchingBefore = (fieldIndex) =>
    contacts.filter((contact) =>
      fields.slice(0, fieldIndex).every(({ suffix, value }) => {
        const selected = form[`${prefix}${suffix}`];
        return !selected || String(value(contact)) === String(selected);
      })
    );

  const selectContact = (id) => {
    const contact = contacts.find((item) => String(item._id) === String(id));
    setForm((prev) => ({
      ...prev,
      ...(contact ? contactSnapshot(contact, prefix) : emptyContactPrefix(prefix)),
      ...(prefix === 'to'
        ? {
            contactId: contact?._id ? String(contact._id) : '',
            recipientName: contact?.name || '',
            number: contactNumber(contact),
            city: contact?.city || '',
            state: contact?.state || '',
          }
        : {}),
    }));
  };

  const selectField = (fieldIndex, selected) => {
    const field = fields[fieldIndex];
    const candidates = matchingBefore(fieldIndex).filter(
      (contact) => String(field.value(contact)) === String(selected)
    );
    if (candidates.length === 1) {
      const contact = candidates[0];
      setForm((prev) => ({
        ...prev,
        ...contactSnapshot(contact, prefix),
        ...(prefix === 'to'
          ? {
              contactId: String(contact._id),
              recipientName: contact.name || '',
              number: contactNumber(contact),
              city: contact.city || '',
              state: contact.state || '',
            }
          : {}),
      }));
      return;
    }
    const changes = { [idKey]: '', [`${prefix}${field.suffix}`]: selected };
    fields.slice(fieldIndex + 1).forEach(({ suffix }) => {
      changes[`${prefix}${suffix}`] = '';
    });
    if (prefix === 'to') {
      changes.contactId = '';
      changes.recipientName = field.suffix === 'Name' ? selected : '';
    }
    setForm((prev) => ({ ...prev, ...changes }));
  };

  const typeField = (suffix, value) => setForm((prev) => {
    const next = { ...prev, [`${prefix}${suffix}`]: value };
    return prefix === 'to' ? { ...syncRecipientAliases(next), contactId: prev.contactId } : next;
  });

  return (
    <fieldset className="arq-contact-group arq-span">
      <legend>{label}</legend>
      <div className="arq-contact-grid">
        <div className="field">
          <label>Contact Directory *</label>
          <AdaptiveSelect required value={form[idKey] || ''} onChange={(e) => selectContact(e.target.value)}>
            <option value="">Select contact</option>
            {contacts.map((contact) => (
              <option key={contact._id} value={contact._id}>
                {personOptionLabel(contact)}
              </option>
            ))}
          </AdaptiveSelect>
        </div>
        {fields.map((field, fieldIndex) => {
          const options = uniqueSorted(matchingBefore(fieldIndex).map(field.value));
          const key = `${prefix}${field.suffix}`;
          return (
            <div
              className={`field arq-contact-field arq-contact-field--${String(field.suffix).toLowerCase()}`}
              key={field.suffix}
            >
              <label htmlFor={options.length ? undefined : `${key}-typed`}>{field.label}</label>
              {options.length ? (
                <AdaptiveSelect
                  value={form[key] || ''}
                  onChange={(e) => selectField(fieldIndex, e.target.value)}
                >
                  <option value="">Select</option>
                  {options.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </AdaptiveSelect>
              ) : (
                // Nothing saved for this person in Contact Directory, so it can be typed for this entry.
                <input
                  id={`${key}-typed`}
                  value={form[key] || ''}
                  placeholder={contacts.length ? 'Not saved, type it here' : ''}
                  onChange={(e) => typeField(field.suffix, e.target.value)}
                />
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

function refId(value) {
  if (!value) return '';
  if (typeof value === 'object') return String(value._id || value.id || '');
  return String(value);
}

function requestLines(request) {
  if (Array.isArray(request?.logisticsProducts) && request.logisticsProducts.length) {
    return request.logisticsProducts;
  }
  return [
    {
      productType: request?.productType || '',
      productId: request?.productId || '',
      productName: request?.assetName || request?.productName || '',
      qty: request?.qty || 1,
    },
  ];
}

function lineId(line) {
  return String(line?.assetRequestLineId || line?.lineId || line?._id || line?.id || '');
}

function lineIsFulfilled(line) {
  const status = String(line?.fulfillmentStatus || line?.status || '').toUpperCase();
  const packageStatus = String(line?.packageStatus || '').trim();
  return (
    status === 'FULFILLED' ||
    status === 'DISPATCHED' ||
    Boolean(line?.fulfilledAt || line?.outwardTransactionId || line?.dispatchId) ||
    PACKAGE_STATUSES.includes(packageStatus)
  );
}

function fulfilledLineIds(request) {
  const candidates = [
    request?.fulfilledLineIds,
    request?.fulfilledAssetRequestLineIds,
    request?.fulfilledProductLineIds,
    request?.fulfilledLogisticsProductLineIds,
    request?.logisticsFulfillment?.fulfilledLineIds,
  ];
  return new Set(candidates.find(Array.isArray)?.map(String) || []);
}

const isNoStockLine = (line) => String(line?.packageStatus || '').trim() === 'No stock';

function requestLineIsFulfilled(request, line, index) {
  // Nothing at all was in stock: the products can still be packed when it arrives.
  if (isNoStockLine(line) && requestLines(request).every(isNoStockLine)) return false;
  if (lineIsFulfilled(line)) return true;
  const fulfilledIds = fulfilledLineIds(request);
  const id = lineId(line);
  return Boolean((id && fulfilledIds.has(id)) || fulfilledIds.has(String(index)));
}

function fulfillmentProgress(request) {
  const lines = requestLines(request);
  const fulfilled = lines.filter((line, index) => requestLineIsFulfilled(request, line, index)).length;
  return { lines, fulfilled, total: lines.length, allFulfilled: lines.length > 0 && fulfilled === lines.length };
}

/** "PARTIALLY_FULFILLED" -> "Partially fulfilled" */
function requestStatusLabel(status) {
  const text = String(status || '').replace(/_/g, ' ').trim().toLowerCase();
  return text ? text[0].toUpperCase() + text.slice(1) : '-';
}

function requestStatusTone(status) {
  return /^(APPROVED|FULFILLED|COMPLETED)$/i.test(String(status || '')) ? 'tone-ok' : 'tone-neutral';
}

/** What is still missing for one product of a package; '' when it is complete. */
function packageItemProblem(item) {
  const name = item.productName || item.productType || 'a product';
  if (!PACKAGE_STATUSES.includes(item.packageStatus)) return `Select the status for ${name}.`;
  if (item.packageStatus === 'No stock') return '';
  if (!(Number(item.qty) > 0)) return `Enter the packed quantity for ${name}.`;
  if (Number(item.qty) > item.requestedQty) return `${name}: only ${item.requestedQty} requested.`;
  if (lineNeedsSerial(item.trackingKind) && !item.serialNumber) return `Serial number is required for ${name}.`;
  if (lineNeedsBatch(item.trackingKind) && !item.batchNumber) return `Batch number is required for ${name}.`;
  if (item.expiryApplicable && !item.expiryDate) return `Expiry date is required for ${name}.`;
  return '';
}

function mapRequestPriority(priority) {
  const raw = String(priority || '').trim();
  if (ISSUE_PRIORITIES.includes(raw)) return raw;
  if (/^urgent$/i.test(raw)) return 'High';
  if (/^not urgent$/i.test(raw)) return 'Medium';
  return 'Medium';
}

function resolveDispatchStatus(row) {
  const s = String(row?.dispatchStatus || '').trim();
  if (s) return s;
  const entry = String(row?.entryType || '');
  if (entry === 'Outward' || entry === 'Return' || !entry) return 'Open';
  return '';
}

function isDispatchTerminal(status) {
  return ['Delivered', 'RTO', 'Closed'].includes(String(status || '').trim());
}

function isDispatchOpen(row) {
  return !isDispatchTerminal(resolveDispatchStatus(row));
}

/** RTO is the courier turning back. A recall goes back to its sender, so Tylo never receives it. */
function isRtoAwaited(row) {
  return resolveDispatchStatus(row) === 'RTO' && row?.entryType === 'Outward' && !row?.rtoReceivedAt;
}

function closedNote(row) {
  if (row?.rtoReceivedAt) return `Received at Tylo · ${formatDateTime(row.rtoReceivedAt)}`;
  if (isRtoAwaited(row)) return 'Not yet received at Tylo';
  const label = row?.deliveryOutcome || resolveDispatchStatus(row);
  return row?.closedAt ? `${label} · ${formatDateTime(row.closedAt)}` : label;
}

const POD_TRACK_URL = 'https://www.dtdc.com/trackshipment';

const EMPTY_ARRAY = Object.freeze([]);

export default function LogisticsOutwardPage() {
  const { can, user, isAdmin, canDelete } = useAuth();
  const canDeleteRows = typeof canDelete === 'function' ? canDelete() : false;
  const [editIssue, setEditIssue] = useState(null);
  const [editIssueForm, setEditIssueForm] = useState({});
  const [editIssueBusy, setEditIssueBusy] = useState(false);
  const [deleteIssueTarget, setDeleteIssueTarget] = useState(null);
  const [deleteIssueBusy, setDeleteIssueBusy] = useState(false);
  const canWrite = can('logistics:write') || can('*');
  const adminUser = isAdmin();
  const canCompleteRequest =
    can('asset-requests:approve') || can('movements:approve') || can('*');
  const [mode, setMode] = useState('manual'); // manual | requests | pods
  const [rows, setRows] = useState([]);
  const [podRows, setPodRows] = useState([]);
  const [requests, setRequests] = useState([]);
  const [meta, setMeta] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [q, setQ] = useState('');
  const debouncedQ = useDebouncedValue(q, 300);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(() => emptyTxnForm(user, { entryType: 'Outward' }));
  const [busy, setBusy] = useState(false);
  const [fulfillingId, setFulfillingId] = useState('');
  const [dispatchedLines, setDispatchedLines] = useState(() => new Set());
  const [statusFilter, setStatusFilter] = useState('Open');
  const [deliveryBusyId, setDeliveryBusyId] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [listMeta, setListMeta] = useState({ page: 1, limit: 25, total: 0, pages: 0 });
  const [listLoading, setListLoading] = useState(false);
  const [podDateFrom, setPodDateFrom] = useState(() => todayLocalDate());
  const [podDateTo, setPodDateTo] = useState(() => todayLocalDate());
  const [podPage, setPodPage] = useState(1);
  const [podLimit, setPodLimit] = useState(25);
  const [podListMeta, setPodListMeta] = useState({ page: 1, limit: 25, total: 0, pages: 0 });
  const [podLoading, setPodLoading] = useState(false);
  const [podExportBusy, setPodExportBusy] = useState(false);
  /** Selected POD row ids for bulk Delivered / Delete / Excel */
  const [podSelectedIds, setPodSelectedIds] = useState(() => new Set());
  const [podBulkBusy, setPodBulkBusy] = useState(false);
  const [bulkPodsOutcomeConfirm, setBulkPodsOutcomeConfirm] = useState(null);
  const [bulkPodsDeleteConfirm, setBulkPodsDeleteConfirm] = useState(false);
  const [deliveryConfirmTarget, setDeliveryConfirmTarget] = useState(null);
  const [rtoReceiveTarget, setRtoReceiveTarget] = useState(null);
  /** Available inward lots keyed by productId → [{ batchNumber, expiryDate, serialNumber, qty }] */
  const [stockLotsByProductId, setStockLotsByProductId] = useState({});

  const cfg = meta?.inOut || {};
  const productTypes = cfg.productTypes || FALLBACK_PRODUCT;
  const issueKinds = cfg.goodsIssueKinds || GOODS_ISSUE_KINDS;
  const showFrom = needsFromContact(form.logisticsKind);
  const showTo = needsToContact(form.logisticsKind);
  const issueKind = normalizeIssueKind(form.logisticsKind);
  const prepareFixedOrigin = issueKind === 'Fresh Dispatch';
  const prepareFixedDestination = issueKind === 'Recall / Pickup';
  const prepareShowSender =
    issueKind === 'Inter Transfer' || issueKind === 'Recall / Pickup';
  const prepareShowRecipient =
    issueKind === 'Fresh Dispatch' ||
    issueKind === 'Inter Transfer' ||
    prepareFixedDestination;
  const categoryDefaults = cfg.categoryDefaults || FALLBACK_CAT_DEFAULTS;
  const warehouses = meta?.warehouses || EMPTY_ARRAY;
  const products = meta?.products || EMPTY_ARRAY;
  const uoms = meta?.uoms || EMPTY_ARRAY;
  const defaultWarehouseName = cfg.defaultWarehouseName || 'Mumbai';

  const uomLabel = useCallback(
    (uomId) => {
      if (!uomId) return '';
      const u = uoms.find((x) => String(x._id) === String(uomId));
      if (!u) return '';
      return u.code ? `${u.name} (${u.code})` : u.name || '';
    },
    [uoms]
  );

  const defaultWarehouseId = useMemo(() => {
    const hit =
      warehouses.find((w) => w.name === defaultWarehouseName) ||
      warehouses.find((w) => String(w.code || '').toUpperCase() === 'WH-MUM') ||
      warehouses.find((w) => /mumbai/i.test(w.name || '') || /mumbai/i.test(w.city || '')) ||
      warehouses[0];
    return hit?._id || '';
  }, [warehouses, defaultWarehouseName]);

  const productsForType = useMemo(
    () =>
      products.filter(
        (p) => !form.productType || resolveProductType(p.productType) === form.productType
      ),
    [products, form.productType]
  );

  const packageVolumetricKg = useMemo(
    () => volumetricWeightKg(form.packageLength, form.packageHeight, form.packageWidth),
    [form.packageLength, form.packageHeight, form.packageWidth],
  );
  const packageApplicableKg = useMemo(
    () => applicableWeightKg(
      form.packageWeight,
      form.packageLength,
      form.packageHeight,
      form.packageWidth,
    ),
    [form.packageWeight, form.packageLength, form.packageHeight, form.packageWidth],
  );

  /** Nothing to send: every product of the package is out of stock. */
  const packageIsEmpty =
    Boolean(fulfillingId) &&
    (form.logisticsProducts || []).every((item) => item.packageStatus === 'No stock');
  const prepareIsCourier = mapDeliveryMode(form.deliveryMode) === 'Courier' && !packageIsEmpty;

  const preparePodDest = useMemo(
    () => ({
      city: form.toCity || form.city || '',
      state: form.toState || form.state || '',
    }),
    [form.toCity, form.city, form.toState, form.state]
  );

  const prepareBillableKg = useMemo(() => {
    if (packageApplicableKg != null && packageApplicableKg > 0) return packageApplicableKg;
    const w = Number(form.packageWeight);
    return Number.isFinite(w) && w > 0 ? w : null;
  }, [packageApplicableKg, form.packageWeight]);

  const courierQuoteOptions = useMemo(() => {
    if (!formOpen || !prepareIsCourier || prepareBillableKg == null) return [];
    return quoteCourierRateCard(prepareBillableKg, preparePodDest);
  }, [formOpen, prepareIsCourier, prepareBillableKg, preparePodDest]);

  useEffect(() => {
    if (!prepareIsCourier || !courierQuoteOptions.length) return;
    const cheapest = courierQuoteOptions.find((o) => o.isCheapest);
    const stillValid = courierQuoteOptions.some((o) => o.id === String(form.podCourierId || ''));
    if (!stillValid && cheapest) {
      setForm((prev) => ({ ...prev, podCourierId: cheapest.id }));
    }
  }, [prepareIsCourier, courierQuoteOptions, form.podCourierId]);

  const loadRows = useCallback(async () => {
    setListLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        entryTypes: 'Outward,Return',
        excludePodBooked: '1',
      });
      if (debouncedQ.trim()) params.set('q', debouncedQ.trim());
      if (statusFilter && statusFilter !== 'All') params.set('dispatchStatus', statusFilter);
      const res = await api(`/logistics/in-out?${params}`);
      const list = (res.data || []).filter(
        (r) => r.entryType !== 'Return' || Boolean(r.logisticsKind)
      );
      setRows(list);
      setListMeta(res.meta || { page, limit, total: 0, pages: 0 });
    } catch (e) {
      setError(e.message);
    } finally {
      setListLoading(false);
    }
  }, [debouncedQ, statusFilter, page, limit]);

  const loadPods = useCallback(async () => {
    setPodLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(podPage),
        limit: String(podLimit),
        dateFrom: podDateFrom || '',
        dateTo: podDateTo || '',
      });
      if (debouncedQ.trim()) params.set('q', debouncedQ.trim());
      const res = await api(`/logistics/in-out/pods?${params}`);
      setPodRows(res.data || []);
      setPodListMeta(res.meta || { page: podPage, limit: podLimit, total: 0, pages: 0 });
      setPodSelectedIds(new Set());
    } catch (e) {
      setError(e.message);
    } finally {
      setPodLoading(false);
    }
  }, [debouncedQ, podDateFrom, podDateTo, podPage, podLimit]);

  const podOpenSelected = useMemo(
    () => podRows.filter((r) => podSelectedIds.has(String(r._id)) && isDispatchOpen(r)),
    [podRows, podSelectedIds]
  );

  const podAllSelected =
    podRows.length > 0 && podRows.every((r) => podSelectedIds.has(String(r._id)));

  const togglePodSelect = (id) => {
    const key = String(id);
    setPodSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const togglePodSelectAll = () => {
    if (podAllSelected) {
      setPodSelectedIds(new Set());
      return;
    }
    setPodSelectedIds(new Set(podRows.map((r) => String(r._id))));
  };

  const clearPodSelection = () => setPodSelectedIds(new Set());

  const downloadPodsExcel = async () => {
    setPodExportBusy(true);
    setError('');
    try {
      const params = new URLSearchParams();
      const selectedIds = [...podSelectedIds]
        .map((id) => String(id || '').trim())
        .filter((id) => id && id !== 'undefined' && id !== 'null');
      const selectedRows = podRows.filter((row) =>
        selectedIds.some((id) => String(row._id) === id)
      );
      if (selectedIds.length) {
        // Selected TXNs only — send both Mongo/file ids and TXN numbers.
        params.set('ids', selectedIds.join(','));
        const keys = selectedRows
          .map((row) => String(row.uniqueKey || '').trim())
          .filter(Boolean);
        if (keys.length) params.set('uniqueKeys', keys.join(','));
      } else {
        params.set('dateFrom', podDateFrom || '');
        params.set('dateTo', podDateTo || '');
        if (debouncedQ.trim()) params.set('q', debouncedQ.trim());
      }
      const label = selectedIds.length
        ? `selected_${selectedIds.length}`
        : podDateFrom && podDateTo && podDateFrom === podDateTo
          ? podDateFrom
          : `${podDateFrom || 'start'}_to_${podDateTo || 'end'}`;
      await downloadExcel(`/logistics/in-out/pods/export?${params.toString()}`, `PODs_${label}.xlsx`);
      setMsg(
        selectedIds.length
          ? `POD Excel downloaded (${selectedIds.length} selected).`
          : 'POD Excel downloaded.'
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setPodExportBusy(false);
    }
  };

  const markPodsBulk = (outcome) => {
    if (!canWrite || !podOpenSelected.length) return;
    const label = outcome === 'RTO' ? 'RTO' : 'Delivered';
    setBulkPodsOutcomeConfirm({ outcome, label, count: podOpenSelected.length });
  };

  const executeMarkPodsBulk = async () => {
    if (!bulkPodsOutcomeConfirm) return;
    const { outcome, label } = bulkPodsOutcomeConfirm;
    setBulkPodsOutcomeConfirm(null);
    setPodBulkBusy(true);
    setError('');
    setMsg('');
    let ok = 0;
    let fail = 0;
    let reason = '';
    try {
      for (const row of podOpenSelected) {
        try {
          await api(`/logistics/in-out/${row._id}/delivery`, {
            method: 'PATCH',
            body: { outcome },
          });
          ok += 1;
        } catch (err) {
          fail += 1;
          reason ||= err.message;
        }
      }
      setMsg(
        fail
          ? `${ok} marked ${label}; ${fail} failed.`
          : `${ok} POD${ok === 1 ? '' : 's'} marked ${label} and closed.`
      );
      if (reason) setError(reason);
      clearPodSelection();
      await loadPods();
      await loadRows();
    } catch (e) {
      setError(e.message);
    } finally {
      setPodBulkBusy(false);
    }
  };

  const deletePodsBulk = () => {
    if (!adminUser || !podSelectedIds.size) return;
    const selected = podRows.filter((r) => podSelectedIds.has(String(r._id)));
    if (!selected.length) return;
    setBulkPodsDeleteConfirm({ count: selected.length, rows: selected });
  };

  const executeDeletePodsBulk = async (deletionReason) => {
    if (!bulkPodsDeleteConfirm) return;
    const { rows: selected } = bulkPodsDeleteConfirm;
    const reasonBody = deletionReasonBody(deletionReason);
    setBulkPodsDeleteConfirm(false);
    setPodBulkBusy(true);
    setError('');
    setMsg('');
    let ok = 0;
    let fail = 0;
    let reason = '';
    try {
      for (const row of selected) {
        try {
          for (const { _id } of row.packageItems || [row]) {
            await api(`/logistics/in-out/${_id}`, {
              method: 'DELETE',
              body: reasonBody,
            });
          }
          ok += 1;
        } catch (err) {
          fail += 1;
          reason ||= err.message;
        }
      }
      setMsg(
        fail
          ? `${ok} deleted; ${fail} failed.`
          : `${ok} POD${ok === 1 ? '' : 's'} deleted.`
      );
      if (reason) setError(reason);
      clearPodSelection();
      await loadPods();
      await loadRows();
    } catch (e) {
      setError(e.message);
    } finally {
      setPodBulkBusy(false);
    }
  };

  const markDelivery = (row, outcome) => {
    if (!canWrite || !row?._id) return;
    if (outcome === 'Closed') return;
    const label = outcome === 'RTO' ? 'RTO' : outcome === 'POD Booked' ? 'POD Booked' : 'Delivered';
    const leavesOpen = outcome === 'POD Booked';
    setDeliveryConfirmTarget({ row, outcome, label, leavesOpen });
  };

  const executeMarkDelivery = async () => {
    if (!deliveryConfirmTarget) return;
    const { row, outcome, label, leavesOpen } = deliveryConfirmTarget;
    setDeliveryConfirmTarget(null);
    setDeliveryBusyId(row._id);
    setError('');
    setMsg('');
    try {
      await api(`/logistics/in-out/${row._id}/delivery`, {
        method: 'PATCH',
        body: { outcome },
      });
      setMsg(
        leavesOpen
          ? `Goods issue marked ${label}.`
          : `Goods issue marked ${label} and closed.`
      );
      await loadRows();
      if (mode === 'pods') await loadPods();
    } catch (e) {
      setError(e.message);
    } finally {
      setDeliveryBusyId('');
    }
  };

  const executeRtoReceived = async () => {
    const row = rtoReceiveTarget;
    if (!row) return;
    setRtoReceiveTarget(null);
    setDeliveryBusyId(row._id);
    setError('');
    setMsg('');
    try {
      const { meta } = await api(`/logistics/in-out/${row._id}/rto-received`, { method: 'PATCH', body: {} });
      setMsg(`Received at Tylo. The stock${meta?.deviceMoved ? ' and the device are' : ' is'} back in the warehouse.`);
      await loadRows();
      if (mode === 'pods') await loadPods();
    } catch (e) {
      setError(e.message);
    } finally {
      setDeliveryBusyId('');
    }
  };

  const loadRequests = useCallback(async () => {
    try {
      const res = await api('/asset-requests?requestType=LOGISTICS&status=APPROVED&limit=500');
      const list = (res.data || []).filter((r) => String(r.status || '') === 'APPROVED');
      setRequests(list);
    } catch {
      setRequests([]);
    }
  }, []);

  const filteredRequests = useMemo(() => {
    const term = debouncedQ.trim().toLowerCase();
    if (!term) return requests;
    return requests.filter((r) => {
      const progress = fulfillmentProgress(r);
      const hay = [
        r.requestNumber,
        r.status,
        r.logisticsKind,
        r.assetName,
        r.toCity,
        r.toName,
        r.toContactId?.city,
        r.toContactId?.name,
        r.requestorId?.fullName,
        r.requestorId?.email,
        r.transportMode,
        ...(progress.lines || []).flatMap((line) => [
          line.productName,
          line.productType,
          line.qty,
        ]),
      ]
        .map((v) => String(v || '').toLowerCase())
        .join(' ');
      return hay.includes(term);
    });
  }, [requests, debouncedQ]);

  useEffect(() => {
    api('/logistics/meta')
      .then((r) => setMeta(r.data))
      .catch(() => {});
    fetchDirectoryPeople()
      .then((rows) => setContacts(rows))
      .catch(() => setContacts([]));
  }, []);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  useEffect(() => {
    if (mode === 'requests') loadRequests();
  }, [mode, loadRequests]);

  useEffect(() => {
    if (mode === 'pods') loadPods();
  }, [mode, loadPods]);

  const stockProductIdsKey = useMemo(() => {
    const ids = new Set();
    if (form.productId) ids.add(String(form.productId));
    for (const row of form.logisticsProducts || []) {
      if (row.productId) ids.add(String(row.productId));
    }
    return [...ids].sort().join(',');
  }, [form.productId, form.logisticsProducts]);

  const stockProductNameById = useMemo(() => {
    const map = {};
    if (form.productId) {
      map[String(form.productId)] = form.productName || '';
    }
    for (const row of form.logisticsProducts || []) {
      if (row.productId) {
        map[String(row.productId)] = row.productName || map[String(row.productId)] || '';
      }
    }
    return map;
  }, [form.productId, form.productName, form.logisticsProducts]);

  useEffect(() => {
    if (!formOpen || !stockProductIdsKey) {
      setStockLotsByProductId({});
      return undefined;
    }
    let cancelled = false;
    const ids = stockProductIdsKey.split(',').filter(Boolean);
    const warehouseId = form.warehouseId || defaultWarehouseId || '';
    (async () => {
      const next = {};
      await Promise.all(
        ids.map(async (productId) => {
          const params = new URLSearchParams({ productId });
          const productName = stockProductNameById[productId] || '';
          if (productName) params.set('productName', productName);
          if (warehouseId) params.set('warehouseId', warehouseId);
          try {
            const res = await api(`/logistics/inventory/lots?${params}`);
            next[productId] = normalizeStockLots(res.data || []);
          } catch {
            // Fallback to raw inventory rows if lots endpoint is unavailable
            try {
              const fallback = new URLSearchParams({
                productId,
                status: 'Available',
                limit: '500',
              });
              if (warehouseId) fallback.set('warehouseId', warehouseId);
              const res = await api(`/logistics/inventory?${fallback}`);
              next[productId] = normalizeStockLots(res.data || []);
            } catch {
              next[productId] = [];
            }
          }
        })
      );
      if (!cancelled) setStockLotsByProductId(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [
    formOpen,
    stockProductIdsKey,
    stockProductNameById,
    form.warehouseId,
    defaultWarehouseId,
  ]);

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const productLabel = productOptionLabel;

  const productDisplayName = productAssetName;

  const openManual = () => {
    const base = emptyTxnForm(user, {
      entryType: 'Outward',
      warehouseId: defaultWarehouseId,
    });
    base.logisticsKind = 'Fresh Dispatch';
    base.priority = 'Medium';
    base.deliveryMode = 'Hand Delivery';
    base.logisticsProducts = [emptyIssueProduct()];
    base.logisticsProductsConfirmed = false;
    setFulfillingId('');
    setForm(base);
    setFormOpen(true);
    setMode('manual');
    setMsg('');
    setError('');
  };

  /** Products still to pack; the ones packed in this visit are known before the list reloads. */
  const remainingLines = (request) =>
    requestLines(request)
      .map((line, index) => ({ line, index }))
      .filter(
        ({ line, index }) =>
          !requestLineIsFulfilled(request, line, index) &&
          !dispatchedLines.has(`${request._id}:${lineId(line) || index}`)
      );

  /** One product of the package, with its stock rules from the Product Master. */
  const packageItem = ({ line, index }) => {
    const productId = refId(line?.productId);
    const name = line?.productName || line?.productId?.name || '';
    const match =
      products.find((product) => String(product._id) === productId) ||
      products.find(
        (product) => String(product.name || '').toLowerCase() === String(name).toLowerCase()
      );
    const productType = match?.productType || line?.productType || '';
    return {
      ...emptyIssueProduct(),
      ...lineTrackingMeta(productType, match, categoryDefaults),
      assetRequestLineId: lineId(line),
      requestLineKey: lineId(line) || String(index),
      productType,
      productId: match?._id || productId,
      productName: (match && (productDisplayName(match) || match.name)) || name,
      qty: String(line?.qty || 1),
      requestedQty: Number(line?.qty) || 1,
      uomId: refId(line?.uomId) || refId(match?.uomId),
      packageStatus: 'Package ready',
    };
  };

  const openFromRequest = (req) => {
    const base = emptyTxnForm(user, {
      entryType: 'Outward',
      warehouseId: defaultWarehouseId,
    });
    const kind = normalizeIssueKind(req.logisticsKind);
    base.logisticsKind = kind;
    if (kind === 'Fresh Dispatch') {
      Object.assign(base, fixedPodPartyFields('from'));
      Object.assign(base, syncRecipientAliases(partyFromRequest(req, 'to')));
    } else if (kind === 'Recall / Pickup') {
      Object.assign(base, partyFromRequest(req, 'from'));
      Object.assign(base, syncRecipientAliases(fixedPodPartyFields('to')));
    } else {
      // Inter Transfer — both ends from Request One
      Object.assign(base, partyFromRequest(req, 'from'));
      Object.assign(base, syncRecipientAliases(partyFromRequest(req, 'to')));
    }
    base.logisticsProducts = remainingLines(req).map(packageItem);
    base.deliveryMode = mapDeliveryMode(req.transportMode);
    base.priority = mapRequestPriority(req.priority);
    base.packageNote = '';
    base.packageWeight = '';
    base.packageLength = '';
    base.packageHeight = '';
    base.packageWidth = '';
    base.declaredPrice = '';
    base.numberOfPieces = '1';
    base.toAddressLine2 = '';
    base.riskSurcharge = 'NO';
    base.podCourierId = '';
    base.requestRemarks = (() => {
      const clientBits = [req.clientName || req.clientCode, req.divisionTherapy, req.hiringMethod]
        .map((v) => String(v || '').trim())
        .filter(Boolean);
      const reason = String(req.reason || '').trim();
      const clientLabel = clientBits.length ? `Client: ${clientBits.join(' · ')}` : '';
      return [clientLabel, reason].filter(Boolean).join(' · ');
    })();
    base.remark = String(req.reason || '').trim();
    setFulfillingId(req._id);
    setForm(base);
    setFormOpen(true);
    setMode('manual');
    setMsg('');
    setError('');
  };

  const onIssueKindChange = (next) => {
    const kind = normalizeIssueKind(next);
    setForm((f) => ({
      ...f,
      logisticsKind: kind,
      ...(kind === 'Fresh Dispatch'
        ? fixedPodPartyFields('from')
        : emptyContactPrefix('from')),
      ...(kind === 'Recall / Pickup'
        ? syncRecipientAliases(fixedPodPartyFields('to'))
        : {
      ...emptyContactPrefix('to'),
      contactId: '',
      recipientName: '',
      empId: '',
      number: '',
      city: '',
      state: '',
          }),
      logisticsProductsConfirmed: false,
    }));
  };

  const updateIssueProduct = (index, changes) => {
    setForm((f) => ({
      ...f,
      logisticsProductsConfirmed: false,
      logisticsProducts: (f.logisticsProducts || []).map((item, i) =>
        i === index ? { ...item, ...changes } : item
      ),
    }));
  };

  const selectIssueProduct = (index, productId) => {
    const duplicate = (form.logisticsProducts || []).some(
      (item, i) => i !== index && productId && String(item.productId) === String(productId)
    );
    if (duplicate) {
      setError('The same product cannot be added more than once.');
      return;
    }
    setError('');
    const product = products.find((item) => String(item._id) === String(productId));
    if (!product) {
      updateIssueProduct(index, { productId: '', productName: '' });
      return;
    }
    const type =
      product.productType || form.logisticsProducts[index]?.productType || '';
    const meta = lineTrackingMeta(type, product, categoryDefaults);
    updateIssueProduct(index, {
      productId: String(product._id),
      productName: productDisplayName(product),
      productType: type,
      trackingKind: meta.trackingKind,
      expiryApplicable: meta.expiryApplicable,
      serialNumber: '',
      batchNumber: '',
      expiryDate: '',
    });
  };

  const addIssueProduct = () => {
    setForm((f) => ({
      ...f,
      logisticsProductsConfirmed: false,
      logisticsProducts: [...(f.logisticsProducts || []), emptyIssueProduct()],
    }));
  };

  const removeIssueProduct = (index) => {
    setForm((f) => ({
      ...f,
      logisticsProductsConfirmed: false,
      logisticsProducts:
        (f.logisticsProducts || []).length <= 1
          ? [emptyIssueProduct()]
          : (f.logisticsProducts || []).filter((_, i) => i !== index),
    }));
  };

  const confirmIssueProducts = () => {
    const list = form.logisticsProducts || [];
    const invalid = list.some(
      (item) => !item.productType || !item.productId || !(Number(item.qty) > 0)
    );
    if (invalid) {
      setError('Each product needs category, model/variant/name, and qty.');
      return;
    }
    const ids = list.map((item) => String(item.productId));
    if (new Set(ids).size !== ids.length) {
      setError('The same product cannot be added more than once.');
      return;
    }
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      const product = products.find((p) => String(p._id) === String(item.productId));
      const meta = lineTrackingMeta(item.productType, product, categoryDefaults);
      if (lineNeedsSerial(meta.trackingKind) && !String(item.serialNumber || '').trim()) {
        setError(
          `Serial number is required for ${item.productName || item.productType || `product ${i + 1}`} (${meta.trackingKind}).`
        );
        return;
      }
      if (lineNeedsBatch(meta.trackingKind) && !String(item.batchNumber || '').trim()) {
        setError(
          `Batch number is required for ${item.productName || item.productType || `product ${i + 1}`} (${meta.trackingKind}).`
        );
        return;
      }
      if (meta.expiryApplicable && !String(item.expiryDate || '').trim()) {
        setError(
          `Expiry date is required for ${item.productName || item.productType || `product ${i + 1}`}.`
        );
        return;
      }
    }
    setError('');
    setForm((f) => ({
      ...f,
      logisticsProductsConfirmed: true,
      logisticsProducts: (f.logisticsProducts || []).map((item) => {
        const product = products.find((p) => String(p._id) === String(item.productId));
        const meta = lineTrackingMeta(item.productType, product, categoryDefaults);
        return {
          ...item,
          trackingKind: meta.trackingKind,
          expiryApplicable: meta.expiryApplicable,
        };
      }),
    }));
  };

  const onProductCategoryChange = (next) => {
    const defaults = categoryDefaults[next] || FALLBACK_CAT_DEFAULTS[next] || {};
    setForm((f) => ({
      ...f,
      productType: next,
      productId: '',
      productName: '',
      programProject: '',
      expiryApplicable: !!defaults.expiryApplicable,
      trackingKind: defaults.trackingKind || 'None',
      expiryDate: defaults.expiryApplicable ? f.expiryDate : '',
      batchOrSerial: defaults.trackingKind === 'None' ? 'N/A' : '',
    }));
  };

  const pickProduct = (productId) => {
    const p = products.find((x) => x._id === productId);
    if (!p) {
      setForm((f) => ({ ...f, productId: '', productName: '', programProject: '' }));
      return;
    }
    const defaults =
      categoryDefaults[p.productType || form.productType] ||
      FALLBACK_CAT_DEFAULTS[p.productType || form.productType] ||
      {};
    const expiryApplicable =
      p.expiryApplicable != null ? !!p.expiryApplicable : !!defaults.expiryApplicable;
    const trackingKind = p.trackingKind || defaults.trackingKind || 'None';
    setForm((f) => ({
      ...f,
      productId: p._id,
      productName: productDisplayName(p),
      programProject: p.programProject || '',
      productType: p.productType || f.productType,
      expiryApplicable,
      trackingKind,
      batchOrSerial: trackingKind === 'None' ? 'N/A' : f.batchOrSerial === 'N/A' ? '' : f.batchOrSerial,
      expiryDate: expiryApplicable ? f.expiryDate : '',
      perUnitCost: p.defaultPerUnitCost != null ? String(p.defaultPerUnitCost) : f.perUnitCost,
    }));
  };

  const openEditIssue = (row) => {
    setEditIssue(row);
    setEditIssueForm({
      qty: String(row.qty ?? ''),
      recipientName: row.recipientName || row.employeeName || row.name || '',
      city: row.city || '',
      deliveryMode: mapDeliveryMode(row.deliveryMode || row.mode) || '',
      awbNumber: row.awbNumber || '',
      remark: row.remark || '',
    });
    setError('');
    setMsg('');
  };

  const saveEditIssue = async () => {
    if (!editIssue) return;
    if (!(Number(editIssueForm.qty) > 0)) {
      setError('Quantity must be greater than zero.');
      return;
    }
    setEditIssueBusy(true);
    setError('');
    setMsg('');
    try {
      const recipient = String(editIssueForm.recipientName || '').trim();
      await api(`/logistics/in-out/${editIssue._id}`, {
        method: 'PATCH',
        body: {
          qty: String(Number(editIssueForm.qty)),
          recipientName: recipient,
          employeeName: recipient,
          name: recipient,
          city: String(editIssueForm.city || '').trim(),
          deliveryMode: editIssueForm.deliveryMode,
          awbNumber: String(editIssueForm.awbNumber || '').trim(),
          remark: String(editIssueForm.remark || '').trim(),
        },
      });
      setMsg(`Goods issue ${editIssue.uniqueKey || ''} updated. Warehouse stock adjusted.`);
      setEditIssue(null);
      loadRows();
    } catch (err) {
      setError(err.message);
    } finally {
      setEditIssueBusy(false);
    }
  };

  const confirmDeleteIssue = async (deletionReason) => {
    if (!deleteIssueTarget) return;
    setDeleteIssueBusy(true);
    setError('');
    setMsg('');
    try {
      await api(`/logistics/in-out/${deleteIssueTarget._id}/delete`, {
        method: 'POST',
        body: deletionReasonBody(deletionReason),
      });
      setMsg(`Goods issue ${deleteIssueTarget.uniqueKey || ''} deleted. Quantity returned to warehouse stock.`);
      setDeleteIssueTarget(null);
      loadRows();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteIssueBusy(false);
    }
  };

  /** Delivered is the main step while a parcel is on its way; the rest sit in the menu. */
  const shipmentActions = (r, { open, canEdit = false }) => (
    <RowActions
      menu={canWrite || canDeleteRows}
      subject={String(r.uniqueKey || 'goods issue')}
      items={[
        canWrite && open && {
          label: 'Mark delivered',
          icon: PackageCheck,
          primary: true,
          disabled: deliveryBusyId === r._id || podBulkBusy,
          onClick: () => markDelivery(r, 'Delivered'),
        },
        canWrite && open && {
          label: 'Mark RTO',
          icon: Undo2,
          hint: 'The courier is returning it',
          disabled: deliveryBusyId === r._id || podBulkBusy,
          onClick: () => markDelivery(r, 'RTO'),
        },
        canWrite && isRtoAwaited(r) && {
          label: 'Received at Tylo',
          icon: PackageCheck,
          hint: 'Puts the stock back',
          disabled: deliveryBusyId === r._id || podBulkBusy,
          onClick: () => setRtoReceiveTarget(r),
        },
        {
          label: 'Track shipment',
          icon: MapPin,
          href: POD_TRACK_URL,
          hint: r.awbNumber ? `Track AWB ${r.awbNumber} on DTDC` : 'Track shipment on DTDC',
        },
        canEdit && canWrite && { label: 'Edit', icon: Pencil, onClick: () => openEditIssue(r) },
        canEdit && canDeleteRows && {
          label: 'Delete',
          icon: Trash2,
          danger: true,
          onClick: () => setDeleteIssueTarget(r),
        },
      ]}
    />
  );

  /** Everything in one parcel: saved together, one POD. The AWB comes later, from Issue in Request One. */
  const savePackage = async ({ kind, wantsPod }) => {
    const items = form.logisticsProducts || [];
    const courier = courierQuoteOptions.find((o) => o.id === String(form.podCourierId));
    const recipient = form.toName || form.recipientName;
    const txnDate = todayLocalDate();
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const { fulfillment } = await api('/logistics/in-out/package', {
        method: 'POST',
        body: {
          entryType: entryTypeForKind(kind),
          assetRequestId: fulfillingId,
          logisticsKind: kind,
          priority: form.priority || 'Medium',
          deliveryMode: mapDeliveryMode(form.deliveryMode),
          warehouseId: form.warehouseId || defaultWarehouseId || null,
          sourceWarehouseId: form.warehouseId || defaultWarehouseId || null,
          contactId: form.toContactId || form.contactId || null,
          fromContactId: form.fromContactId || null,
          fromName: form.fromName || FIXED_POD_ORIGIN.fromName,
          fromNumber: form.fromNumber || FIXED_POD_ORIGIN.fromNumber,
          fromAddress: form.fromAddress || FIXED_POD_ORIGIN.fromAddress,
          fromPinCode: form.fromPinCode || FIXED_POD_ORIGIN.fromPinCode,
          fromCity: form.fromCity || 'Mumbai',
          fromState: form.fromState || 'Maharashtra',
          employeeName: recipient,
          name: recipient,
          recipientName: recipient,
          city: form.toCity || form.city || '',
          state: form.toState || form.state || '',
          number: form.toNumber || form.number || '',
          address: form.toAddress || '',
          toAddress: form.toAddress || '',
          toAddressLine2: form.toAddressLine2 || '',
          pinCode: form.toPinCode || '',
          toPinCode: form.toPinCode || '',
          transactionDate: txnDate,
          transactionDateTime: `${txnDate}T${String(nowLocal()).slice(11, 16)}`,
          remark: form.remark || kind,
          riskSurcharge: 'NO',
          numberOfPieces: '1',
          ...(wantsPod
            ? {
                packageWeight: formatWeightKg(prepareBillableKg),
                packageLength: form.packageLength || '',
                packageHeight: form.packageHeight || '',
                packageWidth: form.packageWidth || '',
                volumetricWeight: formatWeightKg(packageVolumetricKg),
                applicableWeight: formatWeightKg(prepareBillableKg),
                declaredPrice: form.declaredPrice || '',
                serviceType: mapPodServiceType(courier?.name || ''),
                podRemark: courier
                  ? `${courier.name} · ${courier.categoryLabel || courier.zoneLabel || ''} · est. ₹${courier.estimate ?? '-'}`
                  : '',
              }
            : {}),
          items: items.map((item) => ({
            assetRequestLineId: item.assetRequestLineId || null,
            packageStatus: item.packageStatus,
            productId: item.productId || null,
            productType: item.productType,
            productName: item.productName,
            qty: Number(item.qty) || 0,
            uomId: item.uomId || null,
            perUnitCost:
              Number(products.find((p) => String(p._id) === String(item.productId))?.defaultPerUnitCost) || 0,
            trackingKind: item.trackingKind,
            batchOrSerial: lineBatchOrSerial(item),
            serialNumber: item.serialNumber,
            batchNumber: item.batchNumber,
            expiryApplicable: item.expiryApplicable,
            expiryDate: item.expiryApplicable ? item.expiryDate : '',
            contentType: buildPodContentType(item.productType, item.productName),
            courierType: wantsPod ? mapPodCourierType(item.productType) : '',
          })),
        },
      });
      setDispatchedLines(
        (previous) => new Set([
          ...previous,
          ...items
            .filter((item) => item.packageStatus !== 'No stock')
            .map((item) => `${fulfillingId}:${item.requestLineKey}`),
        ])
      );

      const done = wantsPod ? 'Package prepared and one POD booked.' : 'Package prepared.';
      if (fulfillment?.nothingPacked) {
        setMsg('Saved as No stock. The request stays open: prepare it when stock arrives, or cancel it in Request One.');
      } else if (!fulfillment?.allProductLinesFulfilled) {
        setMsg(done);
      } else if (wantsPod) {
        // Stays open: Issue in Request One takes the AWB and completes it.
        setMsg(`${done} When the courier gives the AWB, click Issue on the request in Request One to add it.`);
      } else if (canCompleteRequest) {
        try {
          await api(`/asset-requests/${fulfillingId}/complete`, { method: 'POST', body: {} });
          setMsg(`${done} Linked Goods Issuance Request completed.`);
        } catch (reqErr) {
          setMsg(done);
          setError(`The package was saved, but completing the request failed: ${reqErr.message}`);
        }
      } else {
        setMsg(`${done} An authorized approver must complete the request.`);
      }

      setFormOpen(false);
      setFulfillingId('');
      if (wantsPod) {
        setMode('pods');
        setPodDateFrom(txnDate);
        setPodDateTo(txnDate);
        setPodPage(1);
        loadPods();
      } else {
        setMode('requests');
      }
      loadRows();
      loadRequests();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    if (!canWrite) return;
    const kind = normalizeIssueKind(form.logisticsKind);
    if (!kind || !GOODS_ISSUE_KINDS.includes(kind)) {
      setError('Select an Issue kind.');
      return;
    }
    const isNoStock = packageIsEmpty;
    if (!isNoStock && !form.deliveryMode) {
      setError('Select Delivery mode.');
      return;
    }
    if (fulfillingId) {
      for (const item of form.logisticsProducts || []) {
        const problem = packageItemProblem(item);
        if (problem) {
          setError(problem);
          return;
        }
      }
    }
    if (!ISSUE_PRIORITIES.includes(String(form.priority || '').trim())) {
      setError('Select priority (High, Medium, or Low).');
      return;
    }
    const wantsPod =
      Boolean(fulfillingId) &&
      !isNoStock &&
      mapDeliveryMode(form.deliveryMode) === 'Courier';
    if (wantsPod) {
      if (!(prepareBillableKg > 0)) {
        setError('Enter package weight (and dimensions if needed) so billable weight can be calculated.');
        return;
      }
      if (!(Number(form.packageLength) > 0) || !(Number(form.packageWidth) > 0) || !(Number(form.packageHeight) > 0)) {
        setError('Enter Length, Width and Height (cm) for the courier booking.');
        return;
      }
      if (!String(form.declaredPrice || '').trim()) {
        setError('Enter Declared Price for the shipment.');
        return;
      }
      if (!String(form.fromPinCode || '').trim() || !String(form.fromName || '').trim() || !String(form.fromNumber || '').trim() || !String(form.fromAddress || '').trim()) {
        setError('Complete Origin name, phone, address and pincode.');
        return;
      }
      if (!String(form.toPinCode || '').trim() || !String(form.toName || '').trim() || !String(form.toNumber || '').trim() || !String(form.toAddress || '').trim()) {
        setError('Complete Destination name, phone, address line 1 and pincode.');
        return;
      }
      if (!String(form.podCourierId || '').trim()) {
        setError('Select a courier (plane / truck icon).');
        return;
      }
    }
    if (!isNoStock && needsFromContact(kind) && !form.fromContactId) {
      // Recall / Inter Transfer: sender must come from Contact Directory (Request One)
      if (!(String(form.fromName || '').trim() && String(form.fromAddress || '').trim())) {
        setError('Select Sender / Pickup from Contact Directory.');
        return;
      }
    }
    if (!isNoStock && needsToContact(kind) && !(form.toContactId || form.contactId)) {
      // Fresh Dispatch / Inter Transfer need a recipient contact; Recall uses fixed HQ destination.
      if (kind === 'Recall / Pickup') {
        if (!(String(form.toName || '').trim() && String(form.toAddress || '').trim())) {
          setError('Complete the fixed Destination (Tylo Care HQ).');
          return;
        }
      } else if (!(String(form.toName || '').trim() && String(form.toAddress || '').trim())) {
      setError('Select Send to / Recipient from Contact Directory.');
      return;
      }
    }

    if (fulfillingId) {
      await savePackage({ kind, wantsPod });
      return;
    }

    if (!form.logisticsProductsConfirmed) {
      setError('Confirm products before saving.');
      return;
    }
    const lines = (form.logisticsProducts || []).filter(
      (item) => item.productId && Number(item.qty) > 0
    );
    if (!lines.length) {
      setError('Add at least one product.');
      return;
    }

    setBusy(true);
    setError('');
    setMsg('');
    try {
      const entryType = entryTypeForKind(kind);
      const txnDate = todayLocalDate();
      const txnAt = `${txnDate}T${String(nowLocal()).slice(11, 16)}`;

      for (const line of lines) {
        const product = products.find((p) => String(p._id) === String(line.productId));
        const meta = lineTrackingMeta(
          line.productType || product?.productType,
          product,
          categoryDefaults
        );
        const trackingKind = line.trackingKind || meta.trackingKind;
        const expiryApplicable =
          line.expiryApplicable != null ? !!line.expiryApplicable : meta.expiryApplicable;
        const serialNumber = String(line.serialNumber || form.serialNumber || '').trim();
        const batchNumber = String(line.batchNumber || form.batchNumber || '').trim();
        const expiryDate = String(line.expiryDate || form.expiryDate || '').trim();
        const batchOrSerial =
          lineBatchOrSerial({ ...line, trackingKind, serialNumber, batchNumber }) ||
          (trackingKind === 'None' ? 'N/A' : '');

        if (lineNeedsSerial(trackingKind) && !serialNumber) {
          throw new Error(
            `Serial number is required for ${line.productName || line.productType || 'device'}.`
          );
        }
        if (lineNeedsBatch(trackingKind) && !batchNumber) {
          throw new Error(
            `Batch number is required for ${line.productName || line.productType || 'product'}.`
          );
        }
        if (expiryApplicable && !expiryDate) {
          throw new Error(
            `Expiry date is required for ${line.productName || line.productType || 'product'}.`
          );
        }

        const qty = Number(line.qty) || 0;
        const availParams = new URLSearchParams();
        if (line.productId) availParams.set('productId', line.productId);
        if (form.warehouseId || defaultWarehouseId) {
          availParams.set('warehouseId', form.warehouseId || defaultWarehouseId);
        }
        if (serialNumber) availParams.set('serialNumber', serialNumber);
        if (batchNumber) availParams.set('batchNumber', batchNumber);
        if (expiryDate) availParams.set('expiryDate', expiryDate);
        if (line.productName || product?.name) {
          availParams.set('productName', line.productName || productDisplayName(product) || '');
        }
        const availRes = await api(`/logistics/inventory/availability?${availParams}`);
        const availableQty = Number(availRes.data?.availableQty) || 0;
        if (qty > availableQty) {
          throw new Error(
            `Insufficient available stock for “${line.productName || line.productType || 'product'}” (available ${availableQty}, requested ${qty})`
          );
        }

        await api('/logistics/in-out', {
          method: 'POST',
          body: {
            uniqueKey:
              (typeof crypto !== 'undefined' && crypto.randomUUID && crypto.randomUUID())
              || `out-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
            entryType,
            logisticsKind: kind,
            priority: form.priority || 'Medium',
            riskSurcharge: 'NO',
            deliveryMode: mapDeliveryMode(form.deliveryMode),
            warehouseId: form.warehouseId || defaultWarehouseId || null,
            sourceWarehouseId: form.warehouseId || defaultWarehouseId || null,
            contactId: form.toContactId || form.contactId || null,
            fromContactId: form.fromContactId || null,
            fromName: form.fromName || FIXED_POD_ORIGIN.fromName,
            fromNumber: form.fromNumber || FIXED_POD_ORIGIN.fromNumber,
            fromAddress: form.fromAddress || FIXED_POD_ORIGIN.fromAddress,
            fromPinCode: form.fromPinCode || FIXED_POD_ORIGIN.fromPinCode,
            fromCity: form.fromCity || 'Mumbai',
            fromState: form.fromState || 'Maharashtra',
            productId: line.productId || null,
            productType: line.productType || product?.productType || '',
            productName: line.productName || productDisplayName(product) || '',
            employeeName: form.toName || form.recipientName,
            name: form.toName || form.recipientName,
            recipientName: form.toName || form.recipientName,
            city: form.toCity || form.city || '',
            state: form.toState || form.state || '',
            number: form.toNumber || form.number || '',
            address: form.toAddress || '',
            toAddress: form.toAddress || '',
            pinCode: form.toPinCode || '',
            toPinCode: form.toPinCode || '',
            qty: Number(line.qty) || 0,
            uomId: line.uomId || form.uomId || product?.uomId || null,
            perUnitCost: Number(product?.defaultPerUnitCost || form.perUnitCost) || 0,
            trackingKind,
            batchOrSerial,
            serialNumber,
            batchNumber,
            expiryApplicable,
            expiryDate: expiryApplicable ? expiryDate : '',
            transactionDateTime: txnAt,
            transactionDate: txnDate,
            remark: form.remark || kind,
          },
        });
      }

      setMsg(
        lines.length > 1
          ? `Goods issue saved (${lines.length} products). Kept Open until delivery / RTO is marked.`
          : 'Goods issue saved and kept Open until delivery / RTO is marked.'
      );
      setFormOpen(false);
      loadRows();
      loadRequests();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="logistics-inout ilog-flow">
      <p className="muted" style={{ marginTop: 0 }}>
        Prepare the package here, then add the AWB in Request One when you issue it. Mark
        Delivered or RTO when the shipment completes. When an RTO parcel arrives, mark it
        Received at Tylo to put the stock back.
      </p>

      {(error || msg) && <FeedbackAlerts error={error} message={msg} />}

      <div className="ilog-source-tabs" role="tablist" aria-label="Outward mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'manual'}
          className={`ilog-source-tab${mode === 'manual' ? ' is-active' : ''}`}
          onClick={() => setMode('manual')}
        >
          Manual goods issue
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'requests'}
          className={`ilog-source-tab${mode === 'requests' ? ' is-active' : ''}`}
          onClick={() => {
            setMode('requests');
            setFormOpen(false);
          }}
        >
          From Request One
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'pods'}
          className={`ilog-source-tab${mode === 'pods' ? ' is-active' : ''}`}
          onClick={() => {
            setMode('pods');
            setFormOpen(false);
          }}
        >
          PODs
        </button>
      </div>

      {mode === 'manual' && (
        <>
          <MasterFilterShell
            actions={
              <>
                <button className="btn secondary btn-compact" type="button" onClick={loadRows}>
                  Refresh
                </button>
                {canWrite ? (
                  <button
                    className="btn btn-compact"
                    type="button"
                    onClick={() => {
                      if (formOpen && !fulfillingId) {
                        setFormOpen(false);
                        return;
                      }
                      openManual();
                    }}
                  >
                    {formOpen && !fulfillingId ? 'Close form' : <><Plus size={16} aria-hidden="true" /> Manual goods issue</>}
                  </button>
                ) : null}
                <Link className="btn secondary btn-compact" to="/request-one?type=LOGISTICS">
                  Create Goods Issuance Request
                </Link>
              </>
            }
          >
            <MasterSearchField
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadRows()}
              placeholder="Search TXN, product, recipient, AWB…"
              aria-label="Search goods issues"
            />
            <AdaptiveSelect
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Goods issue status filter"
            >
              {GOODS_ISSUE_STATUS_FILTERS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </AdaptiveSelect>
          </MasterFilterShell>

          {canWrite && formOpen && (
            <form className="card logistics-form logistics-txn-form" onSubmit={save}>
              <h3>{fulfillingId ? 'Prepare package' : 'Manual goods issue'}</h3>

              {!fulfillingId ? (
                <>
                  <h4 className="logistics-form-section">Section 1</h4>
                  <div className="logistics-form-grid logistics-form-grid--inout">
                    <Field label="Issue kind" required>
                      <AdaptiveSelect
                        required
                        value={normalizeIssueKind(form.logisticsKind)}
                        onChange={(e) => onIssueKindChange(e.target.value)}
                      >
                        {issueKinds.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </AdaptiveSelect>
                    </Field>
                    <Field label="Priority" required>
                      <AdaptiveSelect
                        required
                        value={form.priority || 'Medium'}
                        onChange={(e) => setField('priority', e.target.value)}
                      >
                        {ISSUE_PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </AdaptiveSelect>
                    </Field>
                    <Field label="Delivery mode" required>
                      <AdaptiveSelect
                        required
                        value={mapDeliveryMode(form.deliveryMode) || ''}
                        onChange={(e) => setField('deliveryMode', e.target.value)}
                      >
                        <option value="">Select delivery mode</option>
                        {FALLBACK_DELIVERY.map((mode) => (
                          <option key={mode} value={mode}>
                            {mode}
                          </option>
                        ))}
                      </AdaptiveSelect>
                    </Field>
                  </div>

                  <h4 className="logistics-form-section">Section 2 · Products</h4>
                  <fieldset className="arq-product-group">
                    <legend>Products *</legend>
                    <div className="arq-product-list">
                      {(form.logisticsProducts || []).map((item, index) => {
                        const selectedElsewhere = new Set(
                          (form.logisticsProducts || [])
                            .filter((_, i) => i !== index)
                            .map((row) => String(row.productId))
                            .filter(Boolean)
                        );
                        const matchingProducts = products.filter(
                          (product) =>
                            (!item.productType ||
                              resolveProductType(product.productType) === item.productType) &&
                            !selectedElsewhere.has(String(product._id))
                        );
                        const product = products.find(
                          (p) => String(p._id) === String(item.productId)
                        );
                        const meta = lineTrackingMeta(
                          item.productType,
                          product,
                          categoryDefaults
                        );
                        const trackingKind = item.trackingKind || meta.trackingKind;
                        const expiryApplicable =
                          item.expiryApplicable != null
                            ? !!item.expiryApplicable
                            : meta.expiryApplicable;
                        const showSerial = lineNeedsSerial(trackingKind);
                        const showBatch = lineNeedsBatch(trackingKind);
                        const lineLots =
                          stockLotsByProductId[String(item.productId || '')] || [];
                        const lineBatchOpts = batchOptionsFromLots(
                          lineLots,
                          item.expiryDate || ''
                        );
                        const lineExpiryOpts = expiryOptionsFromLots(
                          lineLots,
                          item.batchNumber || ''
                        );
                        const lineSerialOpts = serialOptionsFromLots(
                          lineLots,
                          item.batchNumber || '',
                          item.expiryDate || ''
                        );
                        return (
                          <div className="arq-product-row" key={`issue-product-${index}`}>
                            <div className="arq-product-cell">
                              <label>Product category *</label>
                              <AdaptiveSelect
                                required
                                value={item.productType}
                                disabled={form.logisticsProductsConfirmed}
                                onChange={(event) => {
                                  const nextType = event.target.value;
                                  const nextMeta = lineTrackingMeta(
                                    nextType,
                                    null,
                                    categoryDefaults
                                  );
                                  updateIssueProduct(index, {
                                    productType: nextType,
                                    productId: '',
                                    productName: '',
                                    trackingKind: nextMeta.trackingKind,
                                    expiryApplicable: nextMeta.expiryApplicable,
                                    serialNumber: '',
                                    batchNumber: '',
                                    expiryDate: '',
                                  });
                                }}
                              >
                                <option value="">Select category</option>
                                {productTypes.map((productType) => (
                                  <option key={productType} value={productType}>
                                    {productType}
                                  </option>
                                ))}
                              </AdaptiveSelect>
                            </div>
                            <div className="arq-product-cell">
                              <label>Model/Variant/Name *</label>
                              <AdaptiveSelect
                                required
                                value={item.productId}
                                disabled={!item.productType || form.logisticsProductsConfirmed}
                                onChange={(event) =>
                                  selectIssueProduct(index, event.target.value)
                                }
                              >
                                <option value="">
                                  {item.productType
                                    ? 'Select model / variant / name'
                                    : 'Select category first'}
                                </option>
                                {matchingProducts.map((p) => (
                                  <option key={p._id} value={p._id}>
                                    {productLabel(p)}
                                    {p.code ? ` (${p.code})` : ''}
                                  </option>
                                ))}
                              </AdaptiveSelect>
                            </div>
                            <div className="arq-product-cell">
                              <label>Qty *</label>
                              <input
                                required
                                type="number"
                                disabled={form.logisticsProductsConfirmed}
                                min="0.01"
                                step="any"
                                value={item.qty}
                                onChange={(event) =>
                                  updateIssueProduct(index, { qty: event.target.value })
                                }
                              />
                            </div>
                            {showSerial && (
                              <div className="arq-product-cell">
                                <label>Serial number *</label>
                                {lineSerialOpts.length ? (
                                  <AdaptiveSelect
                                    required
                                    disabled={
                                      !item.productId || form.logisticsProductsConfirmed
                                    }
                                    value={item.serialNumber || ''}
                                    onChange={(event) =>
                                      updateIssueProduct(index, {
                                        serialNumber: event.target.value,
                                      })
                                    }
                                  >
                                    <option value="">Select serial</option>
                                    {lineSerialOpts.map((serial) => (
                                      <option key={serial} value={serial}>
                                        {serial}
                                      </option>
                                    ))}
                                  </AdaptiveSelect>
                                ) : (
                                <input
                                  required
                                  disabled={form.logisticsProductsConfirmed}
                                  value={item.serialNumber || ''}
                                  onChange={(event) =>
                                    updateIssueProduct(index, {
                                      serialNumber: event.target.value,
                                    })
                                  }
                                    placeholder={
                                      item.productId
                                        ? 'No serial in stock'
                                        : 'Select product first'
                                    }
                                  />
                                )}
                              </div>
                            )}
                            {showBatch && (
                              <div className="arq-product-cell">
                                <label>Batch number *</label>
                                <AdaptiveSelect
                                  required
                                  disabled={
                                    !item.productId || form.logisticsProductsConfirmed
                                  }
                                  value={item.batchNumber || ''}
                                  onChange={(event) => {
                                    const picked = pickBatchFromLots(
                                      lineLots,
                                      event.target.value,
                                      item.expiryDate || ''
                                    );
                                    updateIssueProduct(index, {
                                      batchNumber: picked.batchNumber,
                                      expiryDate: expiryApplicable
                                        ? picked.expiryDate
                                        : '',
                                      serialNumber: showSerial ? '' : item.serialNumber || '',
                                    });
                                  }}
                                >
                                  <option value="">
                                    {item.productId
                                      ? lineBatchOpts.length
                                        ? 'Select batch'
                                        : 'No batch in stock'
                                      : 'Select product first'}
                                  </option>
                                  {lineBatchOpts.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.value}
                                      {opt.qty ? ` (qty ${opt.qty})` : ''}
                                    </option>
                                  ))}
                                </AdaptiveSelect>
                              </div>
                            )}
                            {expiryApplicable && (
                              <div className="arq-product-cell">
                                <label>Expiry date *</label>
                                <AdaptiveSelect
                                  required
                                  aria-label="Expiry date"
                                  disabled={
                                    !item.productId || form.logisticsProductsConfirmed
                                  }
                                  value={item.expiryDate || ''}
                                  onChange={(event) => {
                                    const picked = pickExpiryFromLots(
                                      lineLots,
                                      event.target.value,
                                      item.batchNumber || ''
                                    );
                                    updateIssueProduct(index, {
                                      batchNumber: showBatch
                                        ? picked.batchNumber
                                        : item.batchNumber || '',
                                      expiryDate: picked.expiryDate,
                                      serialNumber: showSerial ? '' : item.serialNumber || '',
                                    });
                                  }}
                                >
                                  <option value="">
                                    {item.productId
                                      ? lineExpiryOpts.length
                                        ? 'Select expiry'
                                        : 'No expiry in stock'
                                      : 'Select product first'}
                                  </option>
                                  {lineExpiryOpts.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {formatDate(opt.value) || opt.value}
                                      {opt.qty ? ` (qty ${opt.qty})` : ''}
                                    </option>
                                  ))}
                                </AdaptiveSelect>
                              </div>
                            )}
                            <div className="arq-product-cell arq-product-remove-cell">
                              <span className="arq-product-remove-spacer" aria-hidden="true" />
                              <button
                                className="btn secondary arq-product-remove"
                                type="button"
                                disabled={form.logisticsProductsConfirmed}
                                onClick={() => removeIssueProduct(index)}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <button
                      className="btn secondary btn-compact"
                      type="button"
                      disabled={form.logisticsProductsConfirmed}
                      onClick={addIssueProduct}
                    >
                      <Plus size={16} aria-hidden="true" />
                      Add product
                    </button>
                    <button
                      className="btn btn-compact"
                      type="button"
                      onClick={() =>
                        form.logisticsProductsConfirmed
                          ? setForm((prev) => ({ ...prev, logisticsProductsConfirmed: false }))
                          : confirmIssueProducts()
                      }
                    >
                      {form.logisticsProductsConfirmed ? 'Change products' : 'Confirm products'}
                    </button>
                  </fieldset>

                  {form.logisticsProductsConfirmed && (
                    <>
                      <h4 className="logistics-form-section">Section 3 · Parties</h4>
                      {showFrom ? (
                        <DirectoryPartyFields
                          label="Sender"
                          prefix="from"
                          contacts={contacts}
                          form={form}
                          setForm={setForm}
                        />
                      ) : null}
                      {showTo ? (
                        <DirectoryPartyFields
                          label="Send to / Recipient"
                          prefix="to"
                          contacts={contacts}
                          form={form}
                          setForm={setForm}
                        />
                      ) : null}
                    </>
                  )}
                </>
              ) : (
                <div className="logistics-prepare-package">
                  <section className="logistics-prepare-section" aria-labelledby="prep-goods">
                    <h4 id="prep-goods" className="logistics-form-section">
                      Goods and Shipment
                    </h4>
                    <div className="logistics-prepare-grid logistics-prepare-grid--goods">
                    <Field label="Issue kind">
                        <input
                          readOnly
                          className="is-readonly"
                          value={normalizeIssueKind(form.logisticsKind)}
                        />
                    </Field>
                      <Field
                        label="Delivery mode"
                        required={!packageIsEmpty}
                      >
                      <AdaptiveSelect
                          required={!packageIsEmpty}
                          value={mapDeliveryMode(form.deliveryMode) || ''}
                          onChange={(e) => {
                            const deliveryMode = e.target.value;
                            setForm((prev) => ({
                              ...prev,
                              deliveryMode,
                              ...(mapDeliveryMode(deliveryMode) === 'Courier'
                                ? applyFixedPodOrigin({
                                    fromCity: 'Mumbai',
                                    fromState: 'Maharashtra',
                                  })
                                : { podCourierId: '' }),
                            }));
                          }}
                        >
                          <option value="">Select delivery mode</option>
                          {FALLBACK_DELIVERY.map((mode) => (
                            <option key={mode} value={mode}>
                              {mode}
                          </option>
                        ))}
                      </AdaptiveSelect>
                    </Field>
                      {prepareIsCourier && (
                        <>
                          <Field label="Weight (kg)" required>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              required
                              value={form.packageWeight || ''}
                              onChange={(e) => setField('packageWeight', e.target.value)}
                              placeholder="0.00"
                            />
                          </Field>
                          <Field label="Declared price (₹)" required>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              required
                              value={form.declaredPrice || ''}
                              onChange={(e) => setField('declaredPrice', e.target.value)}
                              placeholder="0"
                            />
                          </Field>
                          <Field label="Length (cm)" required>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              required
                              aria-label="Length cm"
                              placeholder="L"
                              value={form.packageLength || ''}
                              onChange={(e) => setField('packageLength', e.target.value)}
                            />
                          </Field>
                          <Field label="Width (cm)" required>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              required
                              aria-label="Width cm"
                              placeholder="W"
                              value={form.packageWidth || ''}
                              onChange={(e) => setField('packageWidth', e.target.value)}
                            />
                          </Field>
                          <Field label="Height (cm)" required>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              required
                              aria-label="Height cm"
                              placeholder="H"
                              value={form.packageHeight || ''}
                              onChange={(e) => setField('packageHeight', e.target.value)}
                            />
                          </Field>
                          <Field
                            label="Applicable weight"
                            hint={
                              packageVolumetricKg != null
                              ? `Volumetric ${formatWeightKg(packageVolumetricKg)} kg`
                              : 'Max of weight & L×W×H÷5000'
                            }
                          >
                            <input
                              readOnly
                              className="is-readonly"
                              value={
                                packageApplicableKg == null
                                ? ''
                                : `${formatWeightKg(packageApplicableKg)} kg`
                              }
                              placeholder="Auto"
                            />
                          </Field>
                        </>
                      )}
                    </div>
                    <PreparePackageItems
                      items={form.logisticsProducts || []}
                      lotsByProductId={stockLotsByProductId}
                      uomLabel={uomLabel}
                      onChange={updateIssueProduct}
                      comingBack={issueKind === 'Recall / Pickup'}
                    />
                  </section>

                  {(() => {
                    const noStock = packageIsEmpty;
                    const deliverySection = (
                      <section
                        key="prep-delivery"
                        className="logistics-prepare-section"
                        aria-labelledby="prep-delivery"
                      >
                        <h4 id="prep-delivery" className="logistics-form-section">
                          {prepareFixedDestination
                            ? 'Destination Details'
                            : prepareShowSender && prepareShowRecipient
                              ? 'Recipient Details'
                              : 'Delivery Details'}
                        </h4>
                        {noStock ? (
                          <p className="muted logistics-prepare-lede">
                            Addresses are not required when every product is out of stock.
                          </p>
                        ) : prepareFixedDestination ? (
                          <>
                            <p className="muted logistics-prepare-lede">
                              Destination is fixed at Tylo Care HQ for Recall / Pickup.
                            </p>
                            <div className="logistics-prepare-grid logistics-prepare-grid--origin">
                              <Field label="Name" required>
                                <input
                          required
                                  value={form.toName || ''}
                                  onChange={(e) => setField('toName', e.target.value)}
                        />
                      </Field>
                              <Field label="Phone" required>
                                <input
                                  required
                                  value={form.toNumber || ''}
                                  onChange={(e) => setField('toNumber', e.target.value)}
                                />
                              </Field>
                              <Field label="Pin code" required>
                                <input
                                  required
                                  value={form.toPinCode || ''}
                                  onChange={(e) => setField('toPinCode', e.target.value)}
                                />
                              </Field>
                              <Field label="Address" required>
                                <input
                                  required
                                  value={form.toAddress || ''}
                                  onChange={(e) => setField('toAddress', e.target.value)}
                                />
                              </Field>
                  </div>
                          </>
                        ) : prepareShowRecipient ? (
                    <DirectoryPartyFields
                            label="Recipient"
                            prefix="to"
                      contacts={contacts}
                      form={form}
                      setForm={setForm}
                    />
                        ) : null}
                      </section>
                    );

                    const originSection =
                      !noStock && (prepareFixedOrigin || prepareShowSender) ? (
                        <section
                          key="prep-origin"
                          className="logistics-prepare-section"
                          aria-labelledby="prep-origin"
                        >
                          <h4 id="prep-origin" className="logistics-form-section">
                            {prepareFixedOrigin
                              ? 'Origin Details'
                              : issueKind === 'Recall / Pickup'
                                ? 'Pickup / Origin Details'
                                : 'Sender Details'}
                          </h4>
                          {prepareFixedOrigin ? (
                            <>
                              <p className="muted logistics-prepare-lede">
                                Origin is fixed at Tylo Care HQ for Fresh Dispatch.
                              </p>
                              <div className="logistics-prepare-grid logistics-prepare-grid--origin">
                                <Field label="Name" required>
                                  <input
                                    required
                                    value={form.fromName || ''}
                                    onChange={(e) => setField('fromName', e.target.value)}
                                  />
                                </Field>
                                <Field label="Phone" required>
                                  <input
                                    required
                                    value={form.fromNumber || ''}
                                    onChange={(e) => setField('fromNumber', e.target.value)}
                                  />
                                </Field>
                                <Field label="Pin code" required>
                                  <input
                                    required
                                    value={form.fromPinCode || ''}
                                    onChange={(e) => setField('fromPinCode', e.target.value)}
                                  />
                                </Field>
                                <Field label="Address" required>
                                  <input
                                    required
                                    value={form.fromAddress || ''}
                                    onChange={(e) => setField('fromAddress', e.target.value)}
                                  />
                                </Field>
                              </div>
                            </>
                          ) : (
                    <DirectoryPartyFields
                              label={
                                issueKind === 'Recall / Pickup' ? 'Pickup from' : 'Sender'
                              }
                              prefix="from"
                      contacts={contacts}
                      form={form}
                      setForm={setForm}
                    />
                  )}
                        </section>
                      ) : null;

                    // Inter Transfer: Sender then Recipient (both from Request One)
                    if (issueKind === 'Inter Transfer') {
                      return (
                        <>
                          {originSection}
                          {deliverySection}
                        </>
                      );
                    }
                    // Fresh Dispatch: Delivery then fixed Origin
                    // Recall / Pickup: fixed Destination then Pickup origin
                    return (
                      <>
                        {deliverySection}
                        {originSection}
                      </>
                    );
                  })()}

                  {prepareIsCourier ? (
                    <section className="logistics-prepare-section" aria-labelledby="prep-pod">
                      <h4 id="prep-pod" className="logistics-form-section">
                        Book POD
                      </h4>
                      <div className="logistics-prepare-courier-table table-wrap">
                        <table className="inv-table">
                          <thead>
                            <tr>
                              <th>Mode</th>
                              <th>Courier</th>
                              <th>Service Type</th>
                              <th>Category</th>
                              <th className="num">Est. ₹</th>
                            </tr>
                          </thead>
                          <tbody>
                            {courierQuoteOptions.map((opt) => {
                              const selected = String(form.podCourierId) === opt.id;
                              const isSurface =
                                String(opt.mode || '').toLowerCase() === 'surface';
                              const ModeIcon = isSurface ? Truck : Plane;
                              const modeLabel = isSurface ? 'Surface' : 'Air';
                              return (
                                <tr
                                  key={opt.id}
                                  className={
                                    selected
                                      ? 'pod-courier-row is-selected'
                                      : 'pod-courier-row'
                                  }
                                >
                                  <td>
                                    <button
                                      type="button"
                                      className={`pod-mode-icon-btn${
                                        selected ? ' is-selected' : ''
                                      }${isSurface ? ' is-surface' : ' is-air'}`}
                                      aria-pressed={selected}
                                      aria-label={`Select ${opt.name} (${modeLabel})`}
                                      title={modeLabel}
                                      onClick={() => setField('podCourierId', opt.id)}
                                    >
                                      <ModeIcon size={18} aria-hidden />
                                      <span className="pod-mode-label">{modeLabel}</span>
                                    </button>
                                  </td>
                                  <td>
                                    <strong>{opt.courier || opt.name}</strong>
                                    {opt.isCheapest ? (
                                      <span className="badge tone-ok pod-cheapest-badge">
                                        Cheapest
                                      </span>
                                    ) : null}
                                  </td>
                                  <td>{opt.serviceType || '-'}</td>
                                  <td>{opt.categoryLabel || opt.zoneLabel || '-'}</td>
                                  <td className="num">
                                    {opt.estimate != null ? opt.estimate.toFixed(2) : '-'}
                                  </td>
                                </tr>
                              );
                            })}
                            {!courierQuoteOptions.length && (
                              <tr>
                                <td colSpan={5} className="muted">
                                  Enter weight and dimensions above to compare couriers.
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                  </div>
                    </section>
                  ) : null}
                </div>
              )}

              <div className="logistics-form-actions">
                <button className="btn" type="submit" disabled={busy}>
                  {busy
                    ? 'Saving…'
                    : fulfillingId
                      ? prepareIsCourier
                        ? 'Confirm package & book POD'
                        : 'Confirm package'
                      : 'Save goods issue'}
                </button>
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    setFulfillingId('');
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="card card--flush table-wrap">
            <table className="inv-table ilog-txn-table">
              <thead>
                <tr>
                  <th>TXN</th>
                  <th>Date</th>
                  <th>Kind</th>
                  <th>Model/Variant/Name</th>
                  <th className="num">Qty</th>
                  <th>Recipient</th>
                  <th>City</th>
                  <th>Mode</th>
                  <th>AWB</th>
                  <th>Status</th>
                  <th className="ilog-actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const ds = resolveDispatchStatus(r);
                  const open = isDispatchOpen(r);
                  const kind = normalizeIssueKind(r.logisticsKind) || r.entryType || '-';
                  return (
                    <tr key={r._id}>
                      <td className="mono-sm">{r.uniqueKey || '-'}</td>
                      <td className="mono-sm">
                        {formatDate(r.transactionDate || r.transactionDateTime) || '-'}
                      </td>
                      <td>{kind}</td>
                      <td className="ilog-name-cell">
                        <strong>{r.productName || r.itemName || '-'}</strong>
                      </td>
                      <td className="num">{r.qty}</td>
                      <td>
                        {r.recipientName ||
                          r.employeeName ||
                          r.name ||
                          r.fromName ||
                          '-'}
                      </td>
                      <td>{r.city || '-'}</td>
                      <td>{mapDeliveryMode(r.deliveryMode || r.mode) || '-'}</td>
                      <td className="mono-sm">{r.awbNumber || '-'}</td>
                      <td>
                        <span
                          className={`badge ${
                            open
                              ? 'tone-warn'
                              : ds === 'RTO'
                                ? 'tone-danger'
                                : 'tone-ok'
                          }`}
                        >
                          {ds}
                        </span>
                      </td>
                      <td className="ilog-actions-cell">
                        <div className="ilog-row-actions">
                          {canWrite && open ? null : (
                            <span className="muted">
                              {closedNote(r)}
                            </span>
                          )}
                          {shipmentActions(r, { open, canEdit: true })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr>
                    <td colSpan={11} className="muted">
                      No goods issues yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={listMeta.page || page}
            limit={limit}
            total={listMeta.total || 0}
            pages={listMeta.pages || 0}
            loading={listLoading}
            onPageChange={setPage}
            onLimitChange={(n) => {
              setLimit(n);
              setPage(1);
            }}
          />
        </>
      )}

      {mode === 'pods' && (
        <>
          <MasterFilterShell
            actions={
              <>
                <button
                  className="btn secondary btn-compact"
                  type="button"
                  onClick={() => {
                    const today = todayLocalDate();
                    setPodDateFrom(today);
                    setPodDateTo(today);
                    setPodPage(1);
                  }}
                >
                  Today
                </button>
                <button className="btn secondary btn-compact" type="button" onClick={loadPods}>
                  Refresh
                </button>
                {podSelectedIds.size > 0 ? (
                  <>
                    <span className="muted mono-sm">{podSelectedIds.size} selected</span>
                    <button
                      className="btn secondary btn-compact"
                      type="button"
                      onClick={clearPodSelection}
                    >
                      Clear select
                    </button>
                    {canWrite ? (
                      <button
                        className="btn btn-compact"
                        type="button"
                        disabled={podBulkBusy || !podOpenSelected.length}
                        title={
                          podOpenSelected.length
                            ? `Mark ${podOpenSelected.length} open POD(s) Delivered`
                            : 'No open PODs in selection'
                        }
                        onClick={() => markPodsBulk('Delivered')}
                      >
                        {podBulkBusy ? '…' : 'Mark Delivered'}
                      </button>
                    ) : null}
                    {adminUser ? (
                      <button
                        className="btn danger btn-compact"
                        type="button"
                        disabled={podBulkBusy || !podSelectedIds.size}
                        title="Delete selected PODs (Admin only)"
                        onClick={deletePodsBulk}
                      >
                        Delete
                      </button>
                    ) : null}
                  </>
                ) : null}
                <button
                  className="btn btn-compact"
                  type="button"
                  disabled={podExportBusy || podLoading}
                  onClick={downloadPodsExcel}
                  title={
                    podSelectedIds.size
                      ? `Download Excel for ${podSelectedIds.size} selected`
                      : 'Download Excel for current date range'
                  }
                >
                  {podExportBusy
                    ? 'Downloading…'
                    : podSelectedIds.size
                      ? `Download Excel (${podSelectedIds.size})`
                      : 'Download Excel'}
                </button>
              </>
            }
          >
            <MasterSearchField
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadPods()}
              placeholder="Search TXN, AWB, product, recipient…"
              aria-label="Search PODs"
            />
            <StdDateInput
             
              className="master-filter-date"
              value={podDateFrom}
              onChange={(e) => {
                setPodDateFrom(e.target.value);
                setPodPage(1);
              }}
              aria-label="POD booked from"
              title="From"
            />
            <span className="master-filter-date-sep" aria-hidden="true">
              –
            </span>
            <StdDateInput
             
              className="master-filter-date"
              value={podDateTo}
              onChange={(e) => {
                setPodDateTo(e.target.value);
                setPodPage(1);
              }}
              aria-label="POD booked to"
              title="To"
            />
          </MasterFilterShell>

          <div className="card card--flush table-wrap">
            <table className="inv-table">
              <thead>
                <tr>
                  <th className="checkbox-col">
                    <input
                      type="checkbox"
                      checked={podAllSelected}
                      disabled={!podRows.length}
                      onChange={togglePodSelectAll}
                      aria-label="Select all PODs on this page"
                    />
                  </th>
                  <th>TXN</th>
                  <th>POD booked</th>
                  <th>Product</th>
                  <th className="num">Qty</th>
                  <th>Recipient</th>
                  <th>City</th>
                  <th>AWB</th>
                  <th>Weight</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {podRows.map((r) => {
                  const ds = resolveDispatchStatus(r);
                  const open = isDispatchOpen(r);
                  const selected = podSelectedIds.has(String(r._id));
                  return (
                    <tr key={r._id} className={selected ? 'is-selected' : undefined}>
                      <td className="checkbox-col">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => togglePodSelect(r._id)}
                          aria-label={`Select ${r.uniqueKey || r._id}`}
                        />
                      </td>
                      <td className="mono-sm">{r.uniqueKey || '-'}</td>
                      <td className="mono-sm">
                        {formatDateTime(r.podBookedAt) ||
                          formatDate(r.podBookedAt) ||
                          formatDate(r.transactionDate) ||
                          '-'}
                      </td>
                      <td>
                        {(r.packageItems || [r]).map((item) => (
                          <div key={item._id} style={{ whiteSpace: 'nowrap' }}>
                            <strong>{item.productName || item.itemName || '-'}</strong>
                          </div>
                        ))}
                      </td>
                      <td className="num">
                        {(r.packageItems || [r]).map((item) => (
                          <div key={item._id} style={{ whiteSpace: 'nowrap' }}>{item.qty}</div>
                        ))}
                      </td>
                      <td>{r.recipientName || r.employeeName || r.name || '-'}</td>
                      <td>{r.city || r.toCity || '-'}</td>
                      <td className="mono-sm">
                        {r.awbNumber || <span className="muted">Awaited</span>}
                      </td>
                      <td className="mono-sm">
                        {r.applicableWeight || r.packageWeight
                          ? `${r.applicableWeight || r.packageWeight} kg`
                          : '-'}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            open
                              ? 'tone-warn'
                              : ds === 'RTO'
                                ? 'tone-danger'
                                : 'tone-ok'
                          }`}
                        >
                          {ds}
                        </span>
                      </td>
                      <td className="ilog-actions-cell">
                        <div className="ilog-row-actions">
                          {canWrite && open ? null : (
                            <span className="muted">
                              {closedNote(r)}
                            </span>
                          )}
                          {shipmentActions(r, { open })}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!podRows.length && (
                  <tr>
                    <td colSpan={11} className="muted">
                      {podLoading
                        ? 'Loading PODs…'
                        : 'No PODs booked in this date range.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={podListMeta.page || podPage}
            limit={podLimit}
            total={podListMeta.total || 0}
            pages={podListMeta.pages || 0}
            loading={podLoading}
            onPageChange={setPodPage}
            onLimitChange={(n) => {
              setPodLimit(n);
              setPodPage(1);
            }}
          />
        </>
      )}

      {mode === 'requests' && (
        <>
          <MasterFilterShell
            actions={
              <>
                <button className="btn secondary btn-compact" type="button" onClick={loadRequests}>
                  Refresh
                </button>
                <Link className="btn btn-compact" to="/request-one?type=LOGISTICS">
                  <Plus size={16} aria-hidden="true" />
                  New Goods Issuance Request
                </Link>
              </>
            }
          >
            <MasterSearchField
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search number, product, destination, requestor…"
              aria-label="Search Goods Issuance Requests"
            />
          </MasterFilterShell>
          <div className="card card--flush table-wrap">
            <table className="inv-table goods-requests">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Status</th>
                  <th>Kind</th>
                  <th>Asset / Item</th>
                  <th>Destination</th>
                  <th>Requestor</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((r) => {
                  const { lines, fulfilled, total } = fulfillmentProgress(r);
                  const remaining = remainingLines(r).length;
                  const person = r.toName || r.toContactId?.name || '';
                  const city = r.toCity || r.toContactId?.city || '';
                  return (
                  <tr key={r._id}>
                    <td className="goods-requests__number">{r.requestNumber}</td>
                    <td>
                      <span className={`badge ${requestStatusTone(r.status)}`}>{requestStatusLabel(r.status)}</span>
                    </td>
                    <td>{r.logisticsKind || '-'}</td>
                    <td>
                      <ul className="goods-requests__items">
                        {lines.map((line, index) => {
                          const packed = requestLineIsFulfilled(r, line, index);
                          return (
                            <li key={lineId(line) || index} className={packed ? 'is-packed' : undefined}>
                              <span className="goods-requests__tick" aria-hidden="true">
                                {packed && <Check size={12} strokeWidth={3} />}
                              </span>
                              <span className="goods-requests__product">
                                <strong>{line.productName || r.assetName || '-'}</strong>
                                <span className="goods-requests__sub">
                                  {line.productType || 'Product'}
                                  {isNoStockLine(line) ? ', no stock' : packed && ', prepared'}
                                </span>
                              </span>
                              <span className="goods-requests__qty">
                                <strong>{line.qty || 0}</strong>
                                {line.uomId && uomLabel(line.uomId) && (
                                  <span className="goods-requests__sub">{uomLabel(line.uomId)}</span>
                                )}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </td>
                    <td>
                      <strong className="goods-requests__person">{person || city || '-'}</strong>
                      {person && city && <span className="goods-requests__sub">{city}</span>}
                    </td>
                    <td>{r.requestorId?.fullName || r.requestorId?.email || '-'}</td>
                    <td>
                      {canWrite && (
                        <button
                          type="button"
                          className="btn btn-compact"
                          disabled={busy || !remaining}
                          onClick={() => openFromRequest(r)}
                        >
                          {remaining ? 'Prepare package' : 'Prepared'}
                        </button>
                      )}
                      {total > 1 && (
                        <span className="goods-requests__sub goods-requests__progress">
                          {fulfilled} of {total} products prepared
                        </span>
                      )}
                      {!remaining && (
                        <Link className="goods-requests__sub goods-requests__progress" to={`/request-one?requestId=${r._id}`}>
                          Issue in Request One
                        </Link>
                      )}
                    </td>
                  </tr>
                  );
                })}
                {!filteredRequests.length && (
                  <tr>
                    <td colSpan={7} className="muted">
                      {requests.length
                        ? 'No requests match your search.'
                        : 'No open Goods Issuance Requests. Create one in Request One.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
      <ConfirmDialog
        open={Boolean(bulkPodsOutcomeConfirm)}
        title="Update Selected PODs"
        message={`Mark ${bulkPodsOutcomeConfirm?.count} selected POD${bulkPodsOutcomeConfirm?.count === 1 ? '' : 's'} as ${bulkPodsOutcomeConfirm?.label}? They will close automatically.`}
        confirmLabel={podBulkBusy ? 'Updating…' : `Mark ${bulkPodsOutcomeConfirm?.label || ''}`}
        confirmVariant="primary"
        busy={podBulkBusy}
        onConfirm={executeMarkPodsBulk}
        onCancel={() => setBulkPodsOutcomeConfirm(null)}
      />
      <DeleteConfirmDialog
        open={Boolean(bulkPodsDeleteConfirm)}
        title="Delete Selected PODs"
        message={`Permanently delete ${bulkPodsDeleteConfirm?.count} selected POD${bulkPodsDeleteConfirm?.count === 1 ? '' : 's'}? One remark applies to all selected items.`}
        confirmLabel={podBulkBusy ? 'Deleting…' : 'Delete PODs'}
        confirmVariant="danger"
        loading={podBulkBusy}
        onConfirm={executeDeletePodsBulk}
        onCancel={() => {
          if (!podBulkBusy) setBulkPodsDeleteConfirm(false);
        }}
      />
      <ConfirmDialog
        open={Boolean(editIssue)}
        title={`Edit goods issue ${editIssue?.uniqueKey || ''}`}
        message={`${editIssue?.productName || editIssue?.itemName || 'Item'} · changing the quantity adjusts warehouse stock. To change the product, delete this issue and record a new one.`}
        confirmLabel={editIssueBusy ? 'Saving…' : 'Save changes'}
        confirmVariant="primary"
        loading={editIssueBusy}
        confirmDisabled={!(Number(editIssueForm.qty) > 0)}
        onConfirm={saveEditIssue}
        onCancel={() => {
          if (!editIssueBusy) setEditIssue(null);
        }}
      >
        <div className="logistics-form-grid ilog-edit-issue-grid">
          <Field label="Qty" required>
            <input
              className="field-input"
              type="number"
              min="1"
              value={editIssueForm.qty || ''}
              onChange={(e) => setEditIssueForm((f) => ({ ...f, qty: e.target.value }))}
            />
          </Field>
          <Field label="Recipient">
            <input
              className="field-input"
              value={editIssueForm.recipientName || ''}
              onChange={(e) => setEditIssueForm((f) => ({ ...f, recipientName: e.target.value }))}
            />
          </Field>
          <Field label="City">
            <input
              className="field-input"
              value={editIssueForm.city || ''}
              onChange={(e) => setEditIssueForm((f) => ({ ...f, city: e.target.value }))}
            />
          </Field>
          <Field label="Delivery mode">
            <AdaptiveSelect
              value={editIssueForm.deliveryMode || ''}
              onChange={(e) => setEditIssueForm((f) => ({ ...f, deliveryMode: e.target.value }))}
            >
              <option value="">Select delivery mode</option>
              {FALLBACK_DELIVERY.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </AdaptiveSelect>
          </Field>
          <Field label="AWB">
            <input
              className="field-input"
              value={editIssueForm.awbNumber || ''}
              onChange={(e) => setEditIssueForm((f) => ({ ...f, awbNumber: e.target.value }))}
            />
          </Field>
          <Field label="Remark">
            <input
              className="field-input"
              value={editIssueForm.remark || ''}
              onChange={(e) => setEditIssueForm((f) => ({ ...f, remark: e.target.value }))}
            />
          </Field>
        </div>
      </ConfirmDialog>
      <DeleteConfirmDialog
        open={Boolean(deleteIssueTarget)}
        title="Delete goods issue"
        message={`Delete goods issue ${deleteIssueTarget?.uniqueKey || ''} (${deleteIssueTarget?.productName || deleteIssueTarget?.itemName || 'item'}, qty ${deleteIssueTarget?.qty ?? ''})? The quantity will be returned to warehouse stock.`}
        confirmLabel={deleteIssueBusy ? 'Deleting…' : 'Delete issue'}
        confirmVariant="danger"
        loading={deleteIssueBusy}
        onConfirm={confirmDeleteIssue}
        onCancel={() => {
          if (!deleteIssueBusy) setDeleteIssueTarget(null);
        }}
      />
      <ConfirmDialog
        open={Boolean(deliveryConfirmTarget)}
        title="Confirm Status Update"
        message={
          deliveryConfirmTarget?.leavesOpen
            ? `Mark this goods issue as ${deliveryConfirmTarget?.label}?`
            : deliveryConfirmTarget?.outcome === 'RTO' && deliveryConfirmTarget?.row?.entryType === 'Outward'
              ? 'Mark this goods issue as RTO? The courier is returning it. Stock comes back when you mark it Received at Tylo.'
              : `Mark this goods issue as ${deliveryConfirmTarget?.label}? It will close automatically.`
        }
        confirmLabel={deliveryBusyId ? 'Updating…' : `Confirm ${deliveryConfirmTarget?.label || ''}`}
        confirmVariant="primary"
        busy={Boolean(deliveryBusyId)}
        onConfirm={executeMarkDelivery}
        onCancel={() => setDeliveryConfirmTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(rtoReceiveTarget)}
        title="Received at Tylo"
        message="Has this RTO parcel arrived at Tylo? Everything in it goes back into stock. If it was already added by hand as a goods receipt, do not confirm, or it will count twice."
        confirmLabel="Yes, received"
        confirmVariant="primary"
        onConfirm={executeRtoReceived}
        onCancel={() => setRtoReceiveTarget(null)}
      />
    </div>
  );
}
