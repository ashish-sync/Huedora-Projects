import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageAlerts } from '../../components/ui/FeedbackBanner.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from './useCampOpsAuth.js';
import { useSuppressBrowserAutofill, AutofillDecoyFields } from '../../shared/suppressBrowserAutofill.js';
import { campApi, clientMasterApi } from './campOpsApi.js';
import { api } from '../../shared/api.js';
import { cachedGet } from '../../shared/apiCache.js';
import { validateUploadFile } from '../../shared/importErrors.js';
import { trimFormStrings } from './utils/trimInput';
import { toApiDateValue } from './utils/dateFormat';
import { computeDurationHours } from './utils/campSchedule';
import { Ban, Check, Smartphone, X } from 'lucide-react';
import { FormPageHeader } from './components/FormPageHeader';
import { CampLifecycleForm } from './components/CampLifecycleForm';
import { CampLifecycleStepper } from './components/CampLifecycleStepper';
import { CampRowInfoMenu } from './components/CampRowInfoMenu';
import { CampRowIconButton } from './components/CampRowIconButton';
import { CampActionConfirmModal } from './components/CampActionConfirmModal';
import WatchFollowButton from '../notifications/WatchFollowButton.jsx';
import { buildClosureDetails, buildClosurePayload } from './constants/campClosure';
import {
  canCancelOrRefuseCamp,
  cancelOrRefuseLabel,
  resolveCancelOrRefuseAction,
} from './utils/campCancelRefuse.js';
import { buildSourcePreview } from './utils/formatSourceMessage';
import { fetchHealthcareWorkerContactsPage, fetchAssignableContactsForResourceType, ASSIGN_HCW_INITIAL_LIMIT, ASSIGN_HCW_SEARCH_LIMIT } from './utils/fetchHcwContacts.js';
import { searchClientsWithMasters } from './utils/searchClientsWithMasters.js';
import {
  parseClientMasterDivisions,
  applyClientMasterCascade,
  pickSingleOption,
  resolveCampNameOptions,
  resolveClientMasterHealthcareWorkers,
  diagnoseClientMasterHcwGap,
  parseClientMasterListResponse,
} from './utils/clientMasterCascade';
import {
  canSaveCancelledOtherPayouts,
  canEditLifecycleStage,
  campToForm,
  emptyLifecycleForm,
  maxLifecycleStage,
  resolveCampSlot,
  hasReachedLifecycleStage,
  isExecutionCancellationForFinance,
  preferredEditStageForCamp,
  todayIsoDate,
  syncExecutionStatusForSave,
  EXECUTION_STATUS,
  normalizeExecutionStatus,
  normalizeLifecycleStage,
  isCampExecutedForPayout,
  canVisitLifecycleStage,
  lifecycleStageIndex,
} from './constants/campLifecycle';
import { useCampWorkingStage } from './CampWorkingStageContext.jsx';
import { validateRequestStageForm } from './utils/validateRequestStage';
import { campDurationConfirmMessage } from './utils/campDurationWarning';
import { findHcwAssignmentGapConflict } from './utils/hcwAssignmentGap.js';
import { CampFeedbackCard } from './feedback/CampFeedbackCard.jsx';
import { LowRatingNotice } from './feedback/LowRatingNotice.jsx';
import { FeedbackCheckNotice } from './feedback/FeedbackCheckNotice.jsx';
import { FormReopenNotice } from './components/FormReopenNotice.jsx';
import { HcwBackoutNotice } from './components/HcwBackoutNotice.jsx';
import { HcwAssignmentGapAlert } from './components/HcwAssignmentGapAlert.jsx';
import { syncPrimaryContactFields, normalizeContactPersons } from './utils/campContactPersons.js';
import { mergeConsumablesWithTemplate, normalizeConsumablesUsed } from './utils/campConsumables.js';
import { getHcwFinanceBlockers, isHcwReadyForFinance } from './utils/hcwFinanceReadiness.js';
import {
  campAmountForAssignedHcw,
  embeddedServiceProviderId,
  findEmbeddedProviderEmployee,
  resolveCampPayoutPayee,
} from './utils/campPayoutPayee.js';
import { findAssignableHealthcareWorker } from './utils/campHcwContact.js';
import { autocompleteOlaMaps, estimateOlaRoundTripKm } from '../../shared/olaMapsApi.js';
import {
  TRAVEL_STATUS,
  estimatedTravelStatus,
  extractIndiaPin,
  hasExistingTravelKm,
  hasValidCampCoords,
  readTravelEstimateCache,
  resolveHcwOriginCoords,
  resolveHcwTravelPin,
  resolveTravelContact,
  shouldPreserveTravelKm,
  travelEstimateKey,
  usableEstimatedKm,
  writeTravelEstimateCache,
} from './utils/campTravelEstimate.js';

const EDITABLE_STATUSES = ['pending_review', 'approved', 'rejected'];
const NO_DIVISION_MESSAGE = 'Create business unit / division first in Master One → Client Master before creating a camp.';
const NO_METHOD_MESSAGE = 'Configure method in Master One → Client Master for this Client and division.';

const formStringFields = [
  'campaignName', 'campaignType', 'doctorName', 'doctorCode', 'campAddress', 'city', 'state', 'district',
  'pincode', 'latitude', 'longitude', 'googlePlaceId', 'startTime', 'endTime', 'contactPersonLevel', 'fieldPersonName', 'fieldPersonPhone', 'remarks',
  'assignmentNote',
  'kmRoundTripSource', 'kmRoundTripManualReason', 'kmRoundTripEstimateStatus', 'kmRoundTripEstimateKey',
  'hq', 'zone', 'hcwCategory', 'hcwName', 'hcwContact', 'hcwContactId', 'cancellationReason', 'chargeableStatus',
  'anyEscalation', 'inTime', 'outTime', 'attire', 'labCoat', 'transactionId', 'paymentRemark',
  'assignmentStatus', 'assignmentDecision', 'assignmentRefusalReason', 'executionStatus', 'source', 'requestDate',
];

function filterApprovalBlockers(blockers, form, campNameOptions) {
  const campDivision = String(form.campaignType || '').trim();
  const campCampName = String(form.campaignName || '').trim();
  const hasValidDivision = Boolean(campDivision);
  const hasValidCampName = campNameOptions.includes(campCampName);

  return (blockers || []).filter((message) => {
    if (message.includes('division / business unit')) return !hasValidDivision;
    if (message.includes('valid camp name') || message.includes('valid method')) return !hasValidCampName;
    if (message.includes('No matching program in Client Master')) return !(hasValidDivision && hasValidCampName);
    return true;
  });
}

export default function CampFormPage() {
  const { id } = useParams();
  const {
    canEditCampRecord,
    hasPermission,
    canSetHistoricalCampDates,
    isSuperAdmin,
    isPaymentConfirmedAdmin,
    canConfirmPayment,
    canHoldPayment,
    canUnholdPayment,
    canSubmitToFinance,
  } = useAuth();
  const isCampAdmin = Boolean(isPaymentConfirmedAdmin?.() || isSuperAdmin?.());
  const isEdit = Boolean(id);
  /** Without Edit in Access Control the page is for reading; Approve still works its own buttons. */
  const mayEdit = hasPermission('camps:update');
  const navigate = useNavigate();
  const { workingStage } = useCampWorkingStage();
  const [clients, setClients] = useState([]);
  const [divisionPrograms, setDivisionPrograms] = useState([]);
  const [divisionOptions, setDivisionOptions] = useState([]);
  const [programsLoading, setProgramsLoading] = useState(false);
  const [form, setForm] = useState(emptyLifecycleForm);
  const [activeStage, setActiveStage] = useState('request');
  const [campMeta, setCampMeta] = useState(null);
  const [readOnly, setReadOnly] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [executorLinkBusy, setExecutorLinkBusy] = useState(false);
  const [executorLinkCopied, setExecutorLinkCopied] = useState(false);
  const executorLinkCopiedTimerRef = useRef(null);
  const [hcwGapConflict, setHcwGapConflict] = useState(null);
  const [hcwGapApprovalNotice, setHcwGapApprovalNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [submitFinanceBusy, setSubmitFinanceBusy] = useState(false);
  const [financialActionBusy, setFinancialActionBusy] = useState(false);
  const [downloadFinanceBusy, setDownloadFinanceBusy] = useState(false);
  const [fetching, setFetching] = useState(isEdit);
  const [showSourcePreview, setShowSourcePreview] = useState(false);
  const [hcwContacts, setHcwContacts] = useState([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [assignedHcwContact, setAssignedHcwContact] = useState(null);
  const [assignedHcwLoading, setAssignedHcwLoading] = useState(false);
  const [payoutPayeeContact, setPayoutPayeeContact] = useState(null);
  const [payoutPayeeLoading, setPayoutPayeeLoading] = useState(false);
  const [confirmRequest, setConfirmRequest] = useState(null);
  const [durationConfirm, setDurationConfirm] = useState('');
  const [confirmClosureDetails, setConfirmClosureDetails] = useState(null);
  const [confirmReasonDetails, setConfirmReasonDetails] = useState(null);
  const [executionStatusBeforeCancel, setExecutionStatusBeforeCancel] = useState(null);
  const formRef = useRef(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [mappedConsumables, setMappedConsumables] = useState([]);
  const [clientMasterRecords, setClientMasterRecords] = useState([]);
  const [clientMasterLoading, setClientMasterLoading] = useState(false);
  const [clientMasterLoadFailed, setClientMasterLoadFailed] = useState(false);
  const travelEstimateSeqRef = useRef(0);
  const hcwContactsLoadedRef = useRef(false);
  const hcwPersonSearchTimerRef = useRef(null);
  const hcwFilterFetchTimerRef = useRef(null);
  const hcwAssignFiltersRef = useRef({ resourceType: '', state: '', city: '', professions: [] });

  const campStatus = campMeta?.status || 'pending_review';

  function applyCampAccess(camp) {
    const loadedStage = normalizeLifecycleStage(camp.lifecycleStage, 'request');
    const cancelledClosure = isExecutionCancellationForFinance(camp);
    const effectiveReached = cancelledClosure
      ? maxLifecycleStage(loadedStage, 'financial')
      : loadedStage;
    // Always open Cancelled by Tylo/Client on Financial (Other Payouts). The previous
    // `loadedStage !== 'financial'` guard left Users on the locked Execution tab when
    // they clicked Edit from Manage → Execution → Cancelled by Tylo/Client.
    const preferredStage = preferredEditStageForCamp(camp, workingStage);
    setActiveStage(preferredStage);

    if (!mayEdit) {
      setReadOnly(true);
      return;
    }

    if (isCampAdmin) {
      setReadOnly(false);
      return;
    }

    const assignmentEditable = hasReachedLifecycleStage(loadedStage, 'assignment')
      && camp.status === 'approved'
      && canEditLifecycleStage(camp.status, 'assignment', effectiveReached, camp, { isAdmin: isCampAdmin });

    const cancelledFinancialEditable = cancelledClosure
      && camp.status === 'cancelled'
      && (
        canEditLifecycleStage(camp.status, 'financial', effectiveReached, camp, { isAdmin: isCampAdmin })
        || canSaveCancelledOtherPayouts(camp.status, 'financial', effectiveReached, camp)
      );

    // Confirm (all roles) / Hold+Unhold (Admin+) on Financial even without full record edit.
    const paymentActionsEditable = (
      canConfirmPayment?.()
      || canHoldPayment?.()
      || canUnholdPayment?.()
    )
      && normalizeLifecycleStage(camp.lifecycleStage, 'request') === 'financial'
      && String(camp.financePaymentStatus || '').trim().toLowerCase() !== 'paid';

    const financialEditable = cancelledFinancialEditable || paymentActionsEditable;

    if (!canEditCampRecord(camp) && !assignmentEditable && !financialEditable) {
      setReadOnly(true);
      return;
    }

    setReadOnly(
      assignmentEditable || financialEditable
        ? false
        : (!EDITABLE_STATUSES.includes(camp.status) && camp.status !== 'executed'),
    );
  }

  const campLifecycleContext = useMemo(() => ({
    executionStatus: form.executionStatus,
    assignmentRefusalReason: form.assignmentRefusalReason,
    cancelledBy: campMeta?.cancelledBy || form.cancelledBy || '',
    financePaymentStatus: form.financePaymentStatus || campMeta?.financePaymentStatus || '',
    paymentSubmitStatus: form.paymentSubmitStatus || campMeta?.paymentSubmitStatus || '',
  }), [
    form.executionStatus,
    form.assignmentRefusalReason,
    form.cancelledBy,
    form.financePaymentStatus,
    form.paymentSubmitStatus,
    campMeta?.cancelledBy,
    campMeta?.financePaymentStatus,
    campMeta?.paymentSubmitStatus,
  ]);

  const lifecycleEditOpts = useMemo(() => ({ isAdmin: isCampAdmin }), [isCampAdmin]);

  const reachedLifecycleStage = useMemo(() => {
    const raw = normalizeLifecycleStage(campMeta?.lifecycleStage || form.lifecycleStage, 'request');
    if (campStatus === 'cancelled' && isExecutionCancellationForFinance({ status: campStatus, ...campLifecycleContext })) {
      return maxLifecycleStage(raw, 'financial');
    }
    return raw;
  }, [campMeta?.lifecycleStage, form.lifecycleStage, campStatus, campLifecycleContext]);

  useEffect(() => {
    if (!isEdit) {
      setForm((prev) => ({ ...prev, requestDate: todayIsoDate(), lifecycleStage: 'request' }));
      setActiveStage('request');
    }
  }, [isEdit]);

  useEffect(() => {
    // Lean HCW page for Financial payee resolution — Assignment loads via filter callbacks.
    const needsHcwContacts = activeStage === 'financial' || workingStage === 'financial';
    if (!needsHcwContacts) return undefined;
    if (hcwContactsLoadedRef.current) return undefined;
    let cancelled = false;
    setContactsLoading(true);
    fetchHealthcareWorkerContactsPage({ pageSize: 100, maxPages: 1 })
      .then((contacts) => {
        if (!cancelled) {
          setHcwContacts(contacts);
          hcwContactsLoadedRef.current = true;
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setHcwContacts([]);
          setError(err?.message || 'Failed to load Healthcare Worker contacts');
        }
      })
      .finally(() => {
        if (!cancelled) setContactsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeStage, workingStage]);

  const mergeHcwContacts = useCallback((rows) => {
    if (!Array.isArray(rows) || !rows.length) return;
    setHcwContacts((prev) => {
      const byId = new Map(prev.map((c) => [String(c._id), c]));
      for (const row of rows) {
        if (row?._id) byId.set(String(row._id), row);
      }
      return Array.from(byId.values());
    });
  }, []);

  // Server-side Assignment search — wait for state (required) so we never
  // load a nationwide first page and then client-filter down to ~9 in-state rows.
  const hcwAssignFetchSeqRef = useRef(0);
  const hcwAssignAbortRef = useRef(null);
  const handleHcwFiltersChange = useCallback((filters = {}) => {
    const resourceType = String(filters.resourceType || '').trim();
    const state = String(filters.state || '').trim();
    const city = String(filters.city || '').trim();
    const professions = Array.isArray(filters.professions)
      ? filters.professions
      : [];
    hcwAssignFiltersRef.current = { resourceType, state, city, professions };
    // Service Provider employees live on agency rows — load as soon as RT is chosen
    // (state/city refine the list). Other types still require state to avoid a nationwide dump.
    const isServiceProvider = resourceType === 'Service Provider';
    if (!resourceType || (!state && !isServiceProvider)) {
      return;
    }
    if (hcwFilterFetchTimerRef.current) clearTimeout(hcwFilterFetchTimerRef.current);
    const seq = ++hcwAssignFetchSeqRef.current;
    hcwFilterFetchTimerRef.current = setTimeout(() => {
      if (hcwAssignAbortRef.current) {
        try { hcwAssignAbortRef.current.abort(); } catch { /* ignore */ }
      }
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      hcwAssignAbortRef.current = controller;
      setContactsLoading(true);
      fetchAssignableContactsForResourceType(resourceType, {
        state,
        city,
        professions,
        // Wider page for SP so embedded rosters are not truncated off the first page.
        pageSize: isServiceProvider ? Math.max(ASSIGN_HCW_INITIAL_LIMIT, 100) : ASSIGN_HCW_INITIAL_LIMIT,
        maxPages: isServiceProvider ? 3 : 2,
        useCache: false,
        signal: controller?.signal,
      })
        .then((rows) => {
          if (seq !== hcwAssignFetchSeqRef.current) return;
          setHcwContacts(Array.isArray(rows) ? rows : []);
        })
        .catch((err) => {
          if (seq !== hcwAssignFetchSeqRef.current) return;
          if (err?.name === 'AbortError') return;
        })
        .finally(() => {
          if (seq !== hcwAssignFetchSeqRef.current) return;
          setContactsLoading(false);
        });
    }, 200);
  }, []);

  // Server search when the person picker query is not in the preloaded page.
  const handleHcwPersonSearch = useCallback((rawQuery, filters = {}) => {
    const q = String(rawQuery || '').trim();
    if (q.length < 2) return;
    const resourceType = String(filters.resourceType || hcwAssignFiltersRef.current.resourceType || '').trim();
    const state = String(filters.state || hcwAssignFiltersRef.current.state || '').trim();
    const city = String(filters.city || hcwAssignFiltersRef.current.city || '').trim();
    const professions = Array.isArray(filters.professions)
      ? filters.professions
      : (hcwAssignFiltersRef.current.professions || []);
    if (hcwPersonSearchTimerRef.current) clearTimeout(hcwPersonSearchTimerRef.current);
    hcwPersonSearchTimerRef.current = setTimeout(() => {
      const loader = resourceType
        ? fetchAssignableContactsForResourceType(resourceType, {
          q,
          state,
          city,
          professions,
          pageSize: ASSIGN_HCW_SEARCH_LIMIT,
          maxPages: 1,
          useCache: false,
        })
        : fetchHealthcareWorkerContactsPage({
          q,
          state,
          city,
          professions,
          pageSize: ASSIGN_HCW_SEARCH_LIMIT,
          maxPages: 1,
          useCache: false,
        });
      loader
        .then((rows) => mergeHcwContacts(rows))
        .catch(() => {});
    }, 300);
  }, [mergeHcwContacts]);

  useEffect(() => () => {
    if (hcwPersonSearchTimerRef.current) clearTimeout(hcwPersonSearchTimerRef.current);
    if (hcwFilterFetchTimerRef.current) clearTimeout(hcwFilterFetchTimerRef.current);
    if (hcwAssignAbortRef.current) {
      try { hcwAssignAbortRef.current.abort(); } catch { /* ignore */ }
    }
  }, []);

  // Ensure already-assigned HCW is in the picker list even if outside the first page.
  useEffect(() => {
    const id = String(form.hcwContactId || '').trim();
    if (!id || embeddedServiceProviderId(id)) return undefined;
    if (findAssignableHealthcareWorker(hcwContacts, id)) return undefined;
    let cancelled = false;
    api(`/contacts/${id}`)
      .then((res) => {
        const row = res?.data;
        if (cancelled || !row) return;
        setHcwContacts((prev) => {
          if (prev.some((c) => String(c._id) === String(row._id))) return prev;
          return [row, ...prev];
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [form.hcwContactId, hcwContacts]);

  // Financial readiness must use the full Contact Directory document.
  // Execution travel estimate also needs PIN / origin coords from that document.
  // The assign=1 HCW list omits address / banking / KYC fields, so never trust it here.
  useEffect(() => {
    const stage = normalizeLifecycleStage(activeStage, 'request');
    if (!isEdit || !form.hcwContactId || (stage !== 'financial' && stage !== 'execution')) {
      setAssignedHcwContact(null);
      setAssignedHcwLoading(false);
      return undefined;
    }

    const assignmentId = String(form.hcwContactId || '').trim();
    const embeddedProviderId = embeddedServiceProviderId(assignmentId);
    // Embedded roster rows are not Contact Directory documents — load the agency instead.
    const fetchId = embeddedProviderId || assignmentId;
    if (!fetchId) {
      setAssignedHcwContact(null);
      setAssignedHcwLoading(false);
      return undefined;
    }

    let cancelled = false;
    setAssignedHcwLoading(true);
    api(`/contacts/${fetchId}`)
      .then((res) => {
        if (cancelled) return;
        const row = res.data || null;
        if (!row) {
          setAssignedHcwContact(null);
          return;
        }
        // Keep spe: assignment id so payee resolution still treats this as SP-linked staff.
        if (embeddedProviderId) {
          const employee = findEmbeddedProviderEmployee(row, assignmentId);
          setAssignedHcwContact({
            ...row,
            _id: assignmentId,
            serviceProviderContactId: fetchId,
            name: employee?.name || row.name,
            contact: employee?.mobile || employee?.contact || row.contact,
            profession: employee?.profession || row.profession,
            campAmount: employee?.campAmount ?? 0,
            isProviderEmployee: true,
          });
        } else {
          setAssignedHcwContact(row);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAssignedHcwContact(
            findAssignableHealthcareWorker(hcwContacts, assignmentId) || null,
          );
        }
      })
      .finally(() => {
        if (!cancelled) setAssignedHcwLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // intentionally omit hcwContacts — lean list churn must not cancel the full fetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, activeStage, form.hcwContactId]);

  useEffect(() => {
    if (!isEdit || activeStage !== 'financial' || !assignedHcwContact) {
      setPayoutPayeeContact(null);
      setPayoutPayeeLoading(false);
      return undefined;
    }

    const resolved = resolveCampPayoutPayee(assignedHcwContact, hcwContacts);
    const rawPayeeId = String(resolved.payeeContactId || assignedHcwContact._id || '').trim();
    const durablePayeeId = embeddedServiceProviderId(rawPayeeId)
      || (rawPayeeId.startsWith('spe:') ? '' : rawPayeeId);

    if (!durablePayeeId) {
      setPayoutPayeeContact(resolved.payeeContact || assignedHcwContact);
      setPayoutPayeeLoading(false);
      return undefined;
    }

    // Assigned contact is already the full payee document (Individual / Full-Time / SP org).
    const assignedIsFullPayee = String(assignedHcwContact._id) === String(durablePayeeId)
      && Object.prototype.hasOwnProperty.call(assignedHcwContact, 'panNumber');
    if (assignedIsFullPayee) {
      setPayoutPayeeContact(assignedHcwContact);
      setPayoutPayeeLoading(false);
      return undefined;
    }

    // Always reload payee from Contact Directory — lean assign rows lack banking/KYC.
    let cancelled = false;
    setPayoutPayeeLoading(true);
    api(`/contacts/${durablePayeeId}`)
      .then((res) => {
        if (!cancelled) setPayoutPayeeContact(res.data || resolved.payeeContact || assignedHcwContact);
      })
      .catch(() => {
        if (!cancelled) {
          setPayoutPayeeContact(resolved.payeeContact || assignedHcwContact);
        }
      })
      .finally(() => {
        if (!cancelled) setPayoutPayeeLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lean hcwContacts must not cancel full payee fetch
  }, [isEdit, activeStage, assignedHcwContact]);

  // Seed Camp Payout once from Contact Directory when an Executed camp opens Financial
  // with an empty amount. Planned / cancelled camps stay manual. Also keep totalPayout
  // in sync — seeding campAmount alone left totalPayout at 0, and saves then persisted that zero.
  const campPayoutSeedKeyRef = useRef('');
  useEffect(() => {
    if (!isEdit || activeStage !== 'financial') return;
    if (!isCampExecutedForPayout(form)) return;
    const hcwId = String(form.hcwContactId || '').trim();
    const seedKey = `${id || ''}:${hcwId}`;
    if (!hcwId || campPayoutSeedKeyRef.current === seedKey) return;
    if (Number(form.campAmount || 0) > 0) {
      campPayoutSeedKeyRef.current = seedKey;
      return;
    }
    const amount = campAmountForAssignedHcw({
      assignmentId: hcwId,
      assignedContact: assignedHcwContact,
      payeeContact: payoutPayeeContact,
    });
    if (amount <= 0) return;
    campPayoutSeedKeyRef.current = seedKey;
    const travelling = Number(form.travelling || 0) || 0;
    const overtimeExpense = Number(form.overtimeExpense || 0) || 0;
    const otherExpenses = Number(form.otherExpenses || 0) || 0;
    const totalPayout = Math.round((amount + travelling + overtimeExpense + otherExpenses) * 100) / 100;
    updateFields({ campAmount: amount, totalPayout });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot seed per camp+HCW
  }, [isEdit, activeStage, id, form.hcwContactId, form.executionStatus, assignedHcwContact, payoutPayeeContact]);

  useEffect(() => {
    // Only hydrate clients list for edit when a client is already selected.
    // Empty search is owned by CampClientTypeahead (avoids duplicate /clients+/client-master).
    if (!form.clientId) {
      setClients([]);
      return undefined;
    }
    let cancelled = false;
    searchClientsWithMasters(form.clientName || '', { limit: 20 })
      .then((rows) => {
        if (cancelled) return;
        const hasCurrent = rows.some((row) => String(row._id) === String(form.clientId));
        if (hasCurrent) setClients(rows);
        else {
          setClients([
            { _id: form.clientId, name: form.clientName || 'Selected client' },
            ...rows,
          ]);
        }
      })
      .catch(() => {
        if (!cancelled && form.clientId) {
          setClients([{ _id: form.clientId, name: form.clientName || 'Selected client' }]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [form.clientId, form.clientName]);

  useEffect(() => {
    if (!form.clientId) {
      setDivisionPrograms([]);
      setDivisionOptions([]);
      return undefined;
    }

    let cancelled = false;
    setProgramsLoading(true);
    clientMasterApi.listDivisionsByClient(
      form.clientId,
      form.clientName ? { clientName: form.clientName } : undefined,
    )
      .then(({ data }) => {
        if (cancelled) return;
        const { programs, divisions } = parseClientMasterDivisions(data);
        setDivisionPrograms(programs);
        setDivisionOptions(divisions);
        setForm((prev) => {
          const cascaded = applyClientMasterCascade({
            programs,
            currentDivision: prev.campaignType,
            currentMethod: prev.campaignName,
          });
          if (
            cascaded.campaignType === prev.campaignType
            && cascaded.campaignName === prev.campaignName
          ) {
            return prev;
          }
          return {
            ...prev,
            campaignType: cascaded.campaignType,
            campaignName: cascaded.campaignName,
          };
        });
      })
      .catch(() => {
        if (!cancelled) {
          setDivisionPrograms([]);
          setDivisionOptions([]);
        }
      })
      .finally(() => {
        if (!cancelled) setProgramsLoading(false);
      });

    return () => { cancelled = true; };
  }, [form.clientId, form.clientName]);

  useEffect(() => {
    if (!form.clientId && !form.clientName) {
      setMappedConsumables([]);
      setClientMasterRecords([]);
      setClientMasterLoadFailed(false);
      setClientMasterLoading(false);
      return undefined;
    }

    let cancelled = false;
    const clientKey = String(form.clientId || form.clientName || '');
    setClientMasterLoading(true);
    setClientMasterLoadFailed(false);
    campApi.consumablesForCamp(form.clientId, {
      campaignType: form.campaignType,
      campaignName: form.campaignName,
      clientName: form.clientName || undefined,
    })
      .then(({ data }) => {
        if (!cancelled) setMappedConsumables(data?.data || []);
      })
      .catch(() => {
        if (!cancelled) setMappedConsumables([]);
      });

    cachedGet(
      `client-masters:by-client:${clientKey}`,
      () => clientMasterApi.listByClient(
        form.clientId || encodeURIComponent(form.clientName),
        form.clientName ? { clientName: form.clientName } : undefined,
      ).then((response) => parseClientMasterListResponse(response)),
      { ttlMs: 5 * 60 * 1000 },
    )
      .then((records) => {
        if (cancelled) return;
        setClientMasterRecords(Array.isArray(records) ? records : []);
        setClientMasterLoadFailed(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setClientMasterRecords([]);
        setClientMasterLoadFailed(true);
        setError(err?.message || 'Failed to load Client Master for this camp');
      })
      .finally(() => {
        if (!cancelled) setClientMasterLoading(false);
      });

    return () => { cancelled = true; };
  }, [form.clientId, form.clientName, form.campaignType, form.campaignName]);

  useEffect(() => {
    if (!mappedConsumables.length) return undefined;
    setForm((prev) => {
      const merged = mergeConsumablesWithTemplate(mappedConsumables, prev.consumablesUsed, {
        patientsScreened: prev.patientsCount,
      });
      if (JSON.stringify(merged) === JSON.stringify(prev.consumablesUsed)) return prev;
      return { ...prev, consumablesUsed: merged };
    });
    return undefined;
  }, [mappedConsumables]);

  useEffect(() => () => {
    if (executorLinkCopiedTimerRef.current) {
      window.clearTimeout(executorLinkCopiedTimerRef.current);
    }
  }, []);

  useEffect(() => {
    if (!isEdit || !id) return undefined;

    let cancelled = false;
    setFetching(true);
    setError('');
    campApi.get(id)
      .then(({ data }) => {
        if (cancelled) return;
        const camp = data.data;
        setCampMeta({
          _id: camp._id,
          campId: camp.campId,
          status: camp.status,
          source: camp.source,
          approvalBlockers: camp.approvalBlockers || [],
          canApprove: camp.canApprove !== false,
          emailSubject: camp.emailSubject,
          emailSender: camp.emailSender,
          emailRawBody: camp.emailRawBody,
          whatsappSenderPhone: camp.whatsappSenderPhone,
          whatsappRawMessage: camp.whatsappRawMessage,
          submittedAt: camp.submittedAt || camp.createdAt,
          requestReviewStatus: camp.requestReviewStatus || '',
          requestReviewStatusLabel: camp.requestReviewStatusLabel || '',
          informationRequestNote: camp.informationRequestNote || '',
          lifecycleStage: normalizeLifecycleStage(camp.lifecycleStage, 'request'),
          executorFormStatus: camp.executorFormStatus || '',
          executorSubmittedAt: camp.executorSubmittedAt || null,
          executorFormReopens: camp.executorFormReopens || [],
          rejectionReason: camp.rejectionReason || '',
          cancellationReason: camp.cancellationReason || '',
          closureReasonCode: camp.closureReasonCode || '',
          assignmentRefusalReason: camp.assignmentRefusalReason || '',
          cancelledBy: camp.cancelledBy || '',
          remarks: camp.remarks || '',
          clientName: camp.clientName || '',
          campaignName: camp.campaignName || '',
          campaignType: camp.campaignType || '',
          hcwGapOverridePendingApproval: Boolean(camp.hcwGapOverridePendingApproval),
          hcwBackout: camp.hcwBackout || null,
          hcwBackoutOpen: Boolean(camp.hcwBackoutOpen),
          feedbackCheckReason: camp.feedbackCheckReason || '',
          doctorLowRating: camp.doctorLowRating || null,
        });
        setForm(campToForm(camp));
        if (camp.hcwGapOverridePendingApproval) {
          setHcwGapApprovalNotice(
            'This assignment requires approval from your Reporting Manager.',
          );
        } else {
          setHcwGapApprovalNotice('');
        }
        applyCampAccess(camp);
        const financialPaymentAccess = (
          canConfirmPayment?.()
          || canHoldPayment?.()
          || canUnholdPayment?.()
        )
          && normalizeLifecycleStage(camp.lifecycleStage, 'request') === 'financial';
        const cancelledOtherPayoutsAccess = canSaveCancelledOtherPayouts(
          camp.status,
          'financial',
          camp.lifecycleStage,
          camp,
        );
        if (
          mayEdit
          && !canEditCampRecord(camp)
          && !(workingStage === 'assignment' && camp.status === 'approved')
          && !financialPaymentAccess
          && !cancelledOtherPayoutsAccess
        ) {
          setError('You can only edit camps that are pending review.');
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Failed to load camp');
      })
      .finally(() => {
        if (!cancelled) setFetching(false);
      });

    return () => {
      cancelled = true;
    };
    // Load camp once per id — stage/permission changes are handled separately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEdit]);

  useEffect(() => {
    if (!isEdit || !campMeta) return;
    applyCampAccess({
      status: campMeta.status,
      lifecycleStage: campMeta.lifecycleStage,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workingStage, campMeta?.status, campMeta?.lifecycleStage, isEdit]);

  function updateField(field, value) {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'hq') {
        next.hqManuallyEdited = true;
      }
      if (field === 'city' && !prev.hqManuallyEdited) {
        next.hq = value;
      }
      if (field === 'clientId') {
        next.campaignType = '';
        next.campaignName = '';
      }
      if (field === 'campaignType') {
        const campNames = resolveCampNameOptions(divisionPrograms, value);
        next.campaignName = pickSingleOption(campNames);
      }
      if (field === 'startTime') next.startTimeMissing = false;
      if (field === 'campDate') next.campDateUnconfirmed = false;
      if (field === 'startTime' || field === 'endTime') {
        const start = field === 'startTime' ? value : next.startTime;
        const end = field === 'endTime' ? value : next.endTime;
        if (start && end) {
          next.durationHours = computeDurationHours(start, end);
        }
        if (start) {
          next.campSlot = resolveCampSlot(start);
        }
      }
      if (field === 'inTime' || field === 'outTime') {
        next.lifecycleStage = next.lifecycleStage || 'execution';
      }
      return next;
    });
  }

  function updateFields(patch) {
    setForm((prev) => {
      const next = { ...prev, ...patch };
      if (patch.city && !prev.hqManuallyEdited && patch.hq === undefined) {
        next.hq = patch.city;
      }
      return next;
    });
  }

  async function handleSubmitToFinance() {
    if (!id) return;
    const submitStatus = form.paymentSubmitStatus || 'payment_not_checked';
    if (submitStatus === 'payment_hold') {
      setError('Unhold before submitting to Finance One');
      return;
    }
    if (submitStatus !== 'payment_confirmed') {
      setError('Confirm Payment before submitting to Finance One');
      return;
    }
    const payeeResolved = resolveCampPayoutPayee(assignedHcwContact, hcwContacts);
    const payeeContact = payoutPayeeContact || payeeResolved.payeeContact;
    const payeeLabel = payeeResolved.payeeIsServiceProvider ? 'Service Provider' : 'HCW';
    const hcwBlockers = getHcwFinanceBlockers(payeeContact, { label: payeeLabel });
    if (hcwBlockers.length) {
      setError(`Complete ${payeeLabel} profile before Finance submit: ${hcwBlockers.join('; ')}`);
      return;
    }
    setSubmitFinanceBusy(true);
    setError('');
    try {
      const trimmed = trimFormStrings(form, formStringFields);
      const payload = {
        ...form,
        ...trimmed,
        clientId: form.clientId,
        campDate: toApiDateValue(form.campDate),
        durationHours: form.durationHours,
        patientsCount: form.patientsCount,
        editingStage: 'financial',
        lifecycleStage: maxLifecycleStage(reachedLifecycleStage, 'financial'),
        lifecycleOnly: true,
        paymentSubmitStatus: form.paymentSubmitStatus,
      };
      const res = await campApi.submitToFinance(id, payload);
      const camp = res.data?.data || res.data;
      setForm(campToForm(camp));
      setCampMeta((prev) => ({ ...prev, ...(camp || {}) }));
    } catch (err) {
      setError(err?.message || 'Failed to submit to Finance One');
    } finally {
      setSubmitFinanceBusy(false);
    }
  }

  function buildFinanceActionPayload(extra = {}) {
    // Confirm/Hold/Unhold must persist Financial-tab amounts — otherwise Excel export stays stale.
    return {
      campRevenue: form.campRevenue,
      travelRevenue: form.travelRevenue,
      overtimeRevenue: form.overtimeRevenue,
      otherRevenue: form.otherRevenue,
      totalRevenue: form.totalRevenue,
      campAmount: form.campAmount,
      travelling: form.travelling,
      overtimeExpense: form.overtimeExpense,
      otherExpenses: form.otherExpenses,
      totalPayout: form.totalPayout,
      campaignType: form.campaignType,
      campaignName: form.campaignName,
      ...extra,
    };
  }

  function applyCampResponsePreservingFinance(camp) {
    const next = campToForm(camp);
    // Safety net if a payment action response omits an amount the tab still shows.
    const financePreserveKeys = [
      'campRevenue', 'travelRevenue', 'overtimeRevenue', 'otherRevenue', 'totalRevenue',
      'campAmount', 'travelling', 'overtimeExpense', 'otherExpenses', 'totalPayout',
      'netContribution', 'balance',
    ];
    setForm((prev) => {
      const merged = { ...next };
      for (const key of financePreserveKeys) {
        const local = Number(prev[key] || 0);
        const remote = Number(next[key] || 0);
        if (local > 0 && remote === 0) merged[key] = prev[key];
      }
      return merged;
    });
    setCampMeta((prev) => ({ ...prev, ...(camp || {}) }));
  }

  async function handleConfirmPayment() {
    if (!id) return;
    setFinancialActionBusy(true);
    setError('');
    try {
      const res = await campApi.confirmPayment(id, buildFinanceActionPayload());
      const camp = res.data?.data || res.data;
      applyCampResponsePreservingFinance(camp);
    } catch (err) {
      setError(err?.message || 'Failed to confirm payment');
    } finally {
      setFinancialActionBusy(false);
    }
  }

  async function handleHoldPayment(remark) {
    if (!id) return;
    if (!String(remark || form.paymentRemark || '').trim()) {
      setError('Hold Remark is required');
      return;
    }
    setFinancialActionBusy(true);
    setError('');
    try {
      const res = await campApi.holdPayment(id, buildFinanceActionPayload({
        paymentRemark: String(remark || form.paymentRemark || '').trim(),
      }));
      const camp = res.data?.data || res.data;
      applyCampResponsePreservingFinance(camp);
    } catch (err) {
      setError(err?.message || 'Failed to put payment on hold');
    } finally {
      setFinancialActionBusy(false);
    }
  }

  async function handleReleaseHold(remark) {
    if (!id) return;
    if (!String(remark || form.paymentRemark || '').trim()) {
      setError('Unhold Remark is required');
      return;
    }
    setFinancialActionBusy(true);
    setError('');
    try {
      const res = await campApi.releaseHold(id, buildFinanceActionPayload({
        paymentRemark: String(remark || form.paymentRemark || '').trim(),
      }));
      const camp = res.data?.data || res.data;
      applyCampResponsePreservingFinance(camp);
    } catch (err) {
      setError(err?.message || 'Failed to unhold payment');
    } finally {
      setFinancialActionBusy(false);
    }
  }

  async function handleDownloadFinanceExport() {
    if (!id) return;
    setDownloadFinanceBusy(true);
    setError('');
    try {
      await campApi.downloadFinanceExport(id, form.campId || id);
    } catch (err) {
      setError(err?.message || 'Failed to download finance Excel');
    } finally {
      setDownloadFinanceBusy(false);
    }
  }

  async function handleMintExecutorLink() {
    if (!id) {
      setError('Save the camp before creating an executor link');
      return;
    }
    setExecutorLinkBusy(true);
    setError('');
    try {
      const res = await campApi.mintExecutionLink(id);
      const data = res?.data?.data || res?.data || {};
      // Prefer browser origin + path/token — server url can embed a multi-origin CLIENT_ORIGIN list.
      const url = (data.path ? `${window.location.origin}${data.path}` : '')
        || (data.token ? `${window.location.origin}/e/${data.token}` : '')
        || String(data.url || '').trim();
      if (!url || url.includes(',')) {
        setError('Could not create executor link');
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        window.prompt('Copy secure executor link', url);
      }
      setExecutorLinkCopied(true);
      if (executorLinkCopiedTimerRef.current) {
        window.clearTimeout(executorLinkCopiedTimerRef.current);
      }
      executorLinkCopiedTimerRef.current = window.setTimeout(() => {
        setExecutorLinkCopied(false);
        executorLinkCopiedTimerRef.current = null;
      }, 2000);
    } catch (err) {
      setError(err?.message || 'Could not create executor link');
    } finally {
      setExecutorLinkBusy(false);
    }
  }

  async function handleUploadDocuments(fileList, docType, docNote = '') {
    if (!id || !fileList?.length) return;
    let files = Array.from(fileList);
    for (const file of files) {
      const isGps = docType === 'gps_selfie' || docType === 'gps_selfie_out';
      const pre = validateUploadFile(file, {
        maxBytes: 10 * 1024 * 1024,
        acceptExt: isGps
          ? ['.png', '.jpg', '.jpeg', '.webp', '.gif']
          : ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif'],
        label: isGps ? 'GPS selfie' : 'execution document',
      });
      if (pre) {
        setError(pre);
        return;
      }
    }
    if (docType === 'gps_selfie' || docType === 'gps_selfie_out') {
      try {
        const { prepareGpsSelfieForUpload } = await import('./utils/prepareGpsSelfieForUpload.js');
        files = await Promise.all(files.map((file) => prepareGpsSelfieForUpload(file)));
      } catch {
        /* keep originals */
      }
    }
    setUploadBusy(true);
    setError('');
    try {
      const { data } = await campApi.uploadExecutionDocuments(id, files, docType, docNote);
      const camp = data?.data?.data || data?.data || data;
      const fromServer = campToForm(camp);
      setForm((prev) => ({
        ...prev,
        executionDocuments: fromServer.executionDocuments,
        inTimeSelfieUrl: fromServer.inTimeSelfieUrl,
        outTimeSelfieUrl: fromServer.outTimeSelfieUrl,
        updatedAt: camp.updatedAt || prev.updatedAt,
      }));
      setCampMeta((prev) => (prev
        ? {
          ...prev,
          ...camp,
          executionDocuments: fromServer.executionDocuments,
          updatedAt: camp.updatedAt || prev.updatedAt,
        }
        : prev));
    } catch (err) {
      setError(err?.message || 'Failed to upload documents');
    } finally {
      setUploadBusy(false);
    }
  }

  async function handleDeleteExecutionDocument(doc) {
    if (!id || !doc) return;
    const fileId = doc.id || doc.storedName || doc.fileName;
    if (!fileId) return;
    setUploadBusy(true);
    setError('');
    try {
      const { data } = await campApi.deleteExecutionDocument(id, fileId);
      const camp = data?.data?.data || data?.data || data;
      const fromServer = campToForm(camp);
      setForm((prev) => ({
        ...prev,
        executionDocuments: fromServer.executionDocuments,
        inTimeSelfieUrl: fromServer.inTimeSelfieUrl,
        outTimeSelfieUrl: fromServer.outTimeSelfieUrl,
        updatedAt: camp.updatedAt || prev.updatedAt,
      }));
      setCampMeta((prev) => (
        prev
          ? {
            ...prev,
            ...camp,
            executionDocuments: fromServer.executionDocuments,
            inTimeSelfieUrl: fromServer.inTimeSelfieUrl,
            outTimeSelfieUrl: fromServer.outTimeSelfieUrl,
            updatedAt: camp.updatedAt || prev.updatedAt,
          }
          : prev
      ));
    } catch (err) {
      setError(err?.message || 'Failed to remove document');
    } finally {
      setUploadBusy(false);
    }
  }

  function campSnapshotForAction() {
    return {
      ...(campMeta || {}),
      status: campMeta?.status || campStatus,
      lifecycleStage: activeStage || campMeta?.lifecycleStage || form.lifecycleStage,
      executionStatus: form.executionStatus || campMeta?.executionStatus || '',
      chargeableStatus: form.chargeableStatus || campMeta?.chargeableStatus || '',
      assignmentStatus: form.assignmentStatus || campMeta?.assignmentStatus || '',
      clientName: campMeta?.clientName || form.clientName || '',
      campaignName: campMeta?.campaignName || form.campaignName || '',
      campaignType: campMeta?.campaignType || form.campaignType || '',
      campId: campMeta?.campId || form.campId || '',
    };
  }

  function openCampActionConfirm(action, preferredClosureType = '') {
    const camp = campSnapshotForAction();
    // Stamp the Execution Status pick onto the snapshot so the modal title
    // matches immediately (setForm has not re-rendered yet).
    if (preferredClosureType && action === 'closeCamp') {
      camp.executionStatus = preferredClosureType;
    }
    setConfirmRequest({
      mode: 'single',
      action,
      camp,
      stage: activeStage,
    });
    setConfirmClosureDetails(
      action === 'closeCamp'
        ? buildClosureDetails(camp, activeStage, preferredClosureType)
        : null,
    );
    setConfirmReasonDetails(['reject', 'requestInformation'].includes(action) ? { reason: '' } : null);
    setError('');
  }

  function handleExecutionCancellationPick(closureType, previousStatus) {
    setExecutionStatusBeforeCancel(previousStatus || form.executionStatus || '');
    // Reflect the pick in the dropdown while the reason modal is open.
    setForm((prev) => ({ ...prev, executionStatus: closureType }));
    openCampActionConfirm('closeCamp', closureType);
  }

  function closeCampActionConfirm() {
    if (confirmLoading) return;
    if (executionStatusBeforeCancel !== null) {
      const revertTo = executionStatusBeforeCancel;
      setForm((prev) => ({ ...prev, executionStatus: revertTo }));
      setExecutionStatusBeforeCancel(null);
    }
    setConfirmRequest(null);
    setConfirmClosureDetails(null);
    setConfirmReasonDetails(null);
  }

  async function executeCampActionConfirm() {
    if (!confirmRequest || !id) return;

    setConfirmLoading(true);
    setError('');
    try {
      const { action } = confirmRequest;
      const payload = action === 'closeCamp'
        ? buildClosurePayload(
          confirmClosureDetails,
          confirmRequest.camp || campSnapshotForAction(),
          confirmRequest.stage || activeStage,
        )
        : action === 'reject'
          ? { rejectionReason: confirmReasonDetails?.reason?.trim() || '' }
          : action === 'requestInformation'
            ? { informationRequestNote: confirmReasonDetails?.reason?.trim() || '' }
            : {};

      const handlers = {
        closeCamp: campApi.close,
        reject: campApi.reject,
        requestInformation: campApi.requestInformation,
      };
      const handler = handlers[action];
      if (!handler) throw new Error(`Unsupported camp action: ${action}`);

      const closedAs = action === 'closeCamp'
        ? String(confirmClosureDetails?.closureType || '').trim()
        : '';
      const { data } = await handler(id, payload);
      const camp = data.data;
      setCampMeta((prev) => ({
        ...prev,
        status: camp.status,
        lifecycleStage: camp.lifecycleStage || prev?.lifecycleStage || '',
        executionStatus: camp.executionStatus || prev?.executionStatus || '',
        requestReviewStatus: camp.requestReviewStatus || '',
        requestReviewStatusLabel: camp.requestReviewStatusLabel || '',
        informationRequestNote: camp.informationRequestNote || '',
        rejectionReason: camp.rejectionReason || '',
        cancellationReason: camp.cancellationReason || '',
        closureReasonCode: camp.closureReasonCode || '',
        assignmentRefusalReason: camp.assignmentRefusalReason || '',
        cancelledBy: camp.cancelledBy || '',
        remarks: camp.remarks || '',
        chargeableStatus: camp.chargeableStatus || prev?.chargeableStatus || '',
      }));
      setForm(campToForm(camp));
      if (camp.lifecycleStage) {
        setActiveStage(normalizeLifecycleStage(camp.lifecycleStage, activeStage));
      }
      applyCampAccess(camp);
      setConfirmRequest(null);
      setConfirmClosureDetails(null);
      setConfirmReasonDetails(null);
      setExecutionStatusBeforeCancel(null);

      if (action === 'closeCamp') {
        if (closedAs === 'Cancelled by Tylo' || closedAs === 'Cancelled by Client') {
          // Already advanced to Financial — stay on the form so User can enter Other Payouts.
          setError('');
          setInfoMessage(
            'Camp moved to Financial. Enter Other Payouts below, then Save (Camp/Travel/OT stay locked).',
          );
        } else {
        navigate('/camp-one/manage');
        }
      }
    } catch (err) {
      setError(err?.message || 'Action failed');
    } finally {
      setConfirmLoading(false);
    }
  }

  function requestCampAction(_campId, action) {
    openCampActionConfirm(action);
  }

  async function handleSubmit(e, { acknowledgeGapOverride = false, durationConfirmed = false } = {}) {
    if (e?.preventDefault) e.preventDefault();
    const cancelledOtherPayoutsSave = canSaveCancelledOtherPayouts(
      campStatus,
      activeStage,
      reachedLifecycleStage,
      campLifecycleContext,
    );
    if (readOnly && campStatus === 'cancelled' && !isCampAdmin && !cancelledOtherPayoutsSave) return;
    // Financial Save must persist amounts (Excel / Camp Download). Non-admins may save when
    // the Financial stage is editable, or Other Payouts on cancelled closures.
    if (activeStage === 'financial' && !isCampAdmin && !cancelledOtherPayoutsSave) {
      const financialEditable = canEditLifecycleStage(
        campStatus,
        'financial',
        reachedLifecycleStage,
        campLifecycleContext,
        lifecycleEditOpts,
      );
      if (!financialEditable) return;
    }
    if (!acknowledgeGapOverride) setHcwGapConflict(null);

    if (!isEdit && activeStage !== 'request') {
      setError('New camps can only be created at the Request stage.');
      return;
    }

    if (activeStage === 'request' || !isEdit) {
      const requestErrors = validateRequestStageForm(form, {
        canSetHistorical: canSetHistoricalCampDates(),
        existing: isEdit ? campMeta : null,
      });
      if (requestErrors.length) {
        setError(requestErrors[0]);
        return;
      }
      const durationMessage = campDurationConfirmMessage(Number(form.durationHours));
      if (durationMessage && !durationConfirmed) {
        setDurationConfirm(durationMessage);
        return;
      }
      if (!divisionOptions.length) {
        setError(NO_DIVISION_MESSAGE);
        return;
      }
      const campNameOptionsForSave = resolveCampNameOptions(divisionPrograms, form.campaignType, form.campaignName);
      if (!campNameOptionsForSave.length) {
        setError(NO_METHOD_MESSAGE);
        return;
      }
      if (!campNameOptionsForSave.includes(form.campaignName)) {
        setError('Please select a method configured for this Client and division');
        return;
      }
    }

    if (activeStage === 'assignment' && form.hcwContactId) {
      if (!form.hcwCategory || !form.hcwName || !form.hcwContact) {
        setError('HCW Category, Name, and Contact are required when assigning');
        return;
      }
    }

    const assigningHcw = Boolean(
      form.hcwContactId
      && (activeStage === 'assignment' || form.assignmentDecision === 'assign' || form.assignmentStatus === 'Assigned'),
    );
    if (assigningHcw && form.campDate) {
      try {
        const campDate = toApiDateValue(form.campDate);
        const { data } = await campApi.list({
          hcwContactId: form.hcwContactId,
          dateFrom: campDate,
          dateTo: campDate,
          limit: 200,
        });
        const peers = Array.isArray(data?.data) ? data.data : [];
        const gapConflict = findHcwAssignmentGapConflict(
          {
            _id: id,
            campId: campMeta?.campId || form.campId,
            hcwContactId: form.hcwContactId,
            assignmentDecision: 'assign',
            status: campStatus === 'cancelled' || campStatus === 'rejected' ? campStatus : 'approved',
            campDate,
            startTime: form.startTime,
            endTime: form.endTime,
            durationHours: form.durationHours,
          },
          peers,
        );
        if (gapConflict && !acknowledgeGapOverride) {
          setHcwGapConflict(gapConflict);
          setError('');
          return;
        }
        if (!gapConflict) setHcwGapConflict(null);
      } catch {
        // Server still checks the gap on save if the list pre-check fails.
      }
    }

    const trimmed = trimFormStrings(form, formStringFields);
    const contactFields = syncPrimaryContactFields(normalizeContactPersons(form));
    // Server auto-advances to Financial when execution is complete; never send Camp Completed from the client.
    const executionStatus = activeStage === 'execution'
      ? (isCampAdmin
        ? form.executionStatus
        : syncExecutionStatusForSave({
          ...form,
          executionStatus: normalizeExecutionStatus(form.executionStatus) === EXECUTION_STATUS.CAMP_COMPLETED
            ? EXECUTION_STATUS.MARKED_EXECUTED
            : form.executionStatus,
        }))
      : form.executionStatus;
    const requiredProductIds = mappedConsumables.map((item) => item.productId);
    const consumablesUsed = activeStage === 'execution'
      ? normalizeConsumablesUsed(form.consumablesUsed, { requiredProductIds })
      : form.consumablesUsed;

    const FINANCE_KEYS = [
      'campRevenue', 'travelRevenue', 'overtimeRevenue', 'otherRevenue',
      'campAmount', 'travelling', 'overtimeExpense', 'otherExpenses',
      'paidAmount', 'totalRevenue', 'totalPayout', 'netContribution', 'balance',
      'paymentRemark', 'paymentSubmitStatus', 'financePaymentStatus', 'transactionId',
    ];

    const payload = {
      ...form,
      ...trimmed,
      ...contactFields,
      executionStatus,
      ...(activeStage === 'assignment' && form.hcwContactId
        ? { assignmentDecision: 'assign', assignmentRefusalReason: '' }
        : {}),
      ...(acknowledgeGapOverride ? { hcwGapOverrideAcknowledged: true } : {}),
      clientId: form.clientId,
      campDate: toApiDateValue(form.campDate),
      requestDate: toApiDateValue(form.requestDate) || todayIsoDate(),
      durationHours: form.durationHours,
      expectedPatients: Number(String(form.expectedPatients ?? '').trim() || 0),
      patientsCount: form.patientsCount,
      editingStage: isEdit ? activeStage : 'request',
      lifecycleStage: isEdit
        ? maxLifecycleStage(reachedLifecycleStage, activeStage)
        : 'request',
      lifecycleOnly: isEdit && activeStage !== 'request',
      ...(isEdit && (campMeta?.updatedAt || form.updatedAt)
        ? { expectedUpdatedAt: campMeta?.updatedAt || form.updatedAt }
        : {}),
    };
    delete payload.hqManuallyEdited;
    delete payload.addressPlacesAvailable;
    delete payload.markComplete;
    // Request-form answers are kept as submitted; the camp form never rewrites them.
    delete payload.formResponses;

    // Documents are owned by upload/delete endpoints — never replace via full-form Save.
    delete payload.executionDocuments;
    if (form.clearExecutionDocuments === true) {
      payload.executionDocuments = [];
      payload.clearExecutionDocuments = true;
    }

    // Always send consumables on execution save so server can auto-advance when complete
    // (including explicit 0 Usage/Wastage). Empty arrays still need an explicit clear flag.
    if (form.clearConsumablesUsed === true) {
      payload.consumablesUsed = [];
      payload.clearConsumablesUsed = true;
    } else if (activeStage === 'execution') {
      payload.consumablesUsed = consumablesUsed;
    } else {
      delete payload.consumablesUsed;
    }

    // Untouched finance zeros from the form must not overwrite persisted amounts.
    // Camp Payout is auto-picked only for Executed camps on Financial — never on assignment.
    // Cancelled Other Payouts (all users): only mutate otherExpenses; server locks
    // Camp/Travel/OT and recomputes totalPayout from existing parts + new Other.
    // Admins with full financial edit keep the complete finance payload.
    if (activeStage !== 'financial') {
      FINANCE_KEYS.forEach((key) => {
        delete payload[key];
      });
    } else if (cancelledOtherPayoutsSave && !isCampAdmin) {
      FINANCE_KEYS.forEach((key) => {
        if (key !== 'otherExpenses') delete payload[key];
      });
    } else if (cancelledOtherPayoutsSave && isCampAdmin
      && !canEditLifecycleStage(campStatus, 'financial', reachedLifecycleStage, campLifecycleContext, lifecycleEditOpts)) {
      FINANCE_KEYS.forEach((key) => {
        if (key !== 'otherExpenses') delete payload[key];
      });
    }

    setLoading(true);
    setError('');
    try {
      let savedCamp = null;
      if (isEdit) {
        const res = await campApi.update(id, payload);
        savedCamp = res.data?.data || res.data;
        // First-time complete Execution saves move into Finance. Admin corrections
        // on an already-financial camp stay on the Execution tab.
        if (savedCamp && normalizeLifecycleStage(savedCamp.lifecycleStage, 'request') === 'financial'
          && activeStage === 'execution'
          && reachedLifecycleStage !== 'financial') {
          setForm(campToForm(savedCamp));
          setCampMeta((prev) => ({ ...prev, ...savedCamp }));
          setActiveStage('financial');
          setError('');
          setHcwGapConflict(null);
          return;
        }
      } else {
        await campApi.create(payload);
      }

      if (savedCamp?.hcwGapOverridePendingApproval) {
        setForm(campToForm(savedCamp));
        setCampMeta((prev) => ({ ...prev, ...savedCamp }));
        setHcwGapConflict(null);
        setHcwGapApprovalNotice(
          'Assignment saved. This assignment requires approval from your Reporting Manager.',
        );
        setError('');
        return;
      }

      navigate('/camp-one/manage');
    } catch (err) {
      const code = err?.code || err?.error?.code || '';
      const message = err?.message || 'Failed to save camp';
      if (code === 'STALE_UPDATE' || err?.status === 409 && /changed elsewhere|Reload and try again/i.test(message)) {
        setError(message || 'Camp was changed elsewhere. Reload and try again to avoid overwriting newer data.');
      } else if (code === 'HCW_ASSIGNMENT_GAP' || /schedule gap|HCW Schedule Conflict|HCW already has camp/i.test(message)) {
        setHcwGapConflict({
          title: 'HCW Schedule Conflict',
          message,
          approvalMessage: 'If you proceed, this assignment requires approval from your Reporting Manager.',
          softWarning: true,
        });
        setError('');
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  }

  const campNameOptions = useMemo(
    () => resolveCampNameOptions(divisionPrograms, form.campaignType, form.campaignName),
    [divisionPrograms, form.campaignType, form.campaignName],
  );

  const clientMasterProfessions = useMemo(
    () => resolveClientMasterHealthcareWorkers(clientMasterRecords, {
      campaignType: form.campaignType,
      campaignName: form.campaignName,
    }),
    [clientMasterRecords, form.campaignType, form.campaignName],
  );
  const clientMasterProfession = clientMasterProfessions[0] || '';
  const clientMasterHcwGap = useMemo(() => {
    if (clientMasterLoadFailed) return 'load_failed';
    return diagnoseClientMasterHcwGap(clientMasterRecords, {
      campaignType: form.campaignType,
      campaignName: form.campaignName,
    });
  }, [clientMasterLoadFailed, clientMasterRecords, form.campaignType, form.campaignName]);

  const stageReadOnly = useMemo(() => {
    const financialUnlocked = canEditLifecycleStage(
      campStatus,
      'financial',
      reachedLifecycleStage,
      campLifecycleContext,
      lifecycleEditOpts,
    ) || canSaveCancelledOtherPayouts(
      campStatus,
      'financial',
      reachedLifecycleStage,
      campLifecycleContext,
    );
    return {
    request: readOnly || !canEditLifecycleStage(campStatus, 'request', reachedLifecycleStage, campLifecycleContext, lifecycleEditOpts),
    assignment: readOnly || !canEditLifecycleStage(campStatus, 'assignment', reachedLifecycleStage, campLifecycleContext, lifecycleEditOpts),
    execution: readOnly || !canEditLifecycleStage(campStatus, 'execution', reachedLifecycleStage, campLifecycleContext, lifecycleEditOpts),
      financial: readOnly || !financialUnlocked,
    };
  }, [readOnly, campStatus, reachedLifecycleStage, campLifecycleContext, lifecycleEditOpts]);

  const addressLookup = useMemo(() => ({ autocomplete: autocompleteOlaMaps }), []);

  useEffect(() => {
    if (!isEdit || normalizeLifecycleStage(activeStage, 'request') !== 'execution') return undefined;
    if (stageReadOnly.execution) return undefined;

    const contact = resolveTravelContact({
      assignedHcwContact,
      listContact: findAssignableHealthcareWorker(hcwContacts, form.hcwContactId),
      hcwContactId: form.hcwContactId,
    });
    const pin = resolveHcwTravelPin(contact, hcwContacts);
    const destLat = form.latitude;
    const destLng = form.longitude;
    const destPin = form.pincode;
    const hasDest = hasValidCampCoords(form) || Boolean(extractIndiaPin(destPin));
    const key = travelEstimateKey({ pin, destLat, destLng, destPin });
    const origin = resolveHcwOriginCoords(contact);

    // Manual overrides and legacy camps (km set, source empty) must never be auto-overwritten.
    if (shouldPreserveTravelKm(form.kmRoundTripSource, form.kmRoundTrip)) return undefined;

    let status = '';
    if (!form.hcwContactId) status = TRAVEL_STATUS.NO_HCW;
    else if (!pin) status = TRAVEL_STATUS.PIN_MISSING;
    else if (!hasDest) status = TRAVEL_STATUS.COORDS_MISSING;

    if (status) {
      if (form.kmRoundTripEstimateStatus !== status) {
        updateFields({
          kmRoundTripEstimateStatus: status,
          ...(key ? { kmRoundTripEstimateKey: key } : {}),
        });
      }
      return undefined;
    }

    if (form.kmRoundTripEstimateKey === key && form.kmRoundTripEstimateStatus === TRAVEL_STATUS.UNAVAILABLE) {
      return undefined;
    }

    if (form.kmRoundTripEstimateKey === key && hasExistingTravelKm(form.kmRoundTrip)) {
      const nextStatus = estimatedTravelStatus(pin);
      if (form.kmRoundTripSource === 'auto' && form.kmRoundTripEstimateStatus !== nextStatus) {
        updateFields({ kmRoundTripEstimateStatus: nextStatus });
      }
      return undefined;
    }

    const cachedKm = usableEstimatedKm(readTravelEstimateCache(key)?.kmRoundTrip);
    if (cachedKm) {
      updateFields({
        kmRoundTrip: cachedKm,
        kmRoundTripSource: 'auto',
        kmRoundTripEstimateStatus: estimatedTravelStatus(pin),
        kmRoundTripEstimateKey: key,
      });
      return undefined;
    }

    const seq = ++travelEstimateSeqRef.current;
    if (form.kmRoundTripEstimateStatus !== TRAVEL_STATUS.ESTIMATING) {
      updateFields({ kmRoundTripEstimateStatus: TRAVEL_STATUS.ESTIMATING });
    }

    estimateOlaRoundTripKm({ pin, destLat, destLng, destPin, ...origin })
      .then((data) => {
        if (seq !== travelEstimateSeqRef.current) return;
        const km = usableEstimatedKm(data?.kmRoundTrip);
        if (!km) {
          updateFields({
            kmRoundTripEstimateStatus: TRAVEL_STATUS.UNAVAILABLE,
            kmRoundTripEstimateKey: key,
          });
          return;
        }
        writeTravelEstimateCache(key, data);
        updateFields({
          kmRoundTrip: km,
          kmRoundTripSource: 'auto',
          kmRoundTripEstimateStatus: estimatedTravelStatus(pin),
          kmRoundTripEstimateKey: key,
        });
      })
      .catch(() => {
        if (seq !== travelEstimateSeqRef.current) return;
        updateFields({
          kmRoundTripEstimateStatus: TRAVEL_STATUS.UNAVAILABLE,
          kmRoundTripEstimateKey: key,
        });
      });

    return () => {
      travelEstimateSeqRef.current += 1;
    };
  }, [
    isEdit,
    activeStage,
    stageReadOnly.execution,
    form.hcwContactId,
    form.latitude,
    form.longitude,
    form.pincode,
    form.kmRoundTrip,
    form.kmRoundTripSource,
    form.kmRoundTripEstimateKey,
    hcwContacts,
    assignedHcwContact,
  ]);

  if (fetching) {
    return <div className="empty-state">Loading camp...</div>;
  }

  if (!isEdit && !hasPermission('camps:create')) {
    return (
      <div className="empty-state">
        <p>You do not have permission to create camps.</p>
        <button type="button" className="btn secondary" onClick={() => navigate('/camp-one/manage')}>
          Back to camps
        </button>
      </div>
    );
  }

  if (!isEdit && workingStage !== 'request') {
    return (
      <div className="empty-state">
        <p>New camps can only be added at the Request stage. Switch to Request to create a camp.</p>
        <button type="button" className="btn secondary" onClick={() => navigate('/camp-one/manage')}>
          Back to camps
        </button>
      </div>
    );
  }

  const visibleApprovalBlockers = campMeta?.status === 'pending_review' && campMeta.canApprove === false
    ? filterApprovalBlockers(campMeta.approvalBlockers, form, campNameOptions)
    : [];

  const hasNoDivisions = Boolean(form.clientId) && !programsLoading && divisionOptions.length === 0;
  const hasNoMethods = Boolean(form.clientId) && Boolean(form.campaignType) && !programsLoading && campNameOptions.length === 0;
  const financeSubmitted = Boolean(form.submittedToFinanceAt);
  const canManageConfirmPayment = Boolean(canConfirmPayment?.());
  const canManageHoldPayment = Boolean(canHoldPayment?.());
  const canManageUnholdPayment = Boolean(canUnholdPayment?.());
  const isCancelledForFinance = campStatus === 'cancelled'
    && isExecutionCancellationForFinance({ status: campStatus, ...campLifecycleContext });
  const payeeResolved = resolveCampPayoutPayee(assignedHcwContact, hcwContacts);
  const payeeContact = payoutPayeeContact || payeeResolved.payeeContact;
  const payeeLabel = payeeResolved.payeeIsServiceProvider ? 'Service Provider' : 'HCW';
  const hcwFinanceBlockers = activeStage === 'financial'
    && !financeSubmitted
    && !isCancelledForFinance
    && !assignedHcwLoading
    && !payoutPayeeLoading
    ? getHcwFinanceBlockers(payeeContact, { label: payeeLabel })
    : [];
  // Users may Submit to Finance One after Confirm Payment even when Financial fields are locked.
  const showFinanceSubmit = isEdit
    && Boolean(canSubmitToFinance?.())
    && activeStage === 'financial'
    && !financeSubmitted
    && (
      isCampAdmin
      || form.paymentSubmitStatus === 'payment_confirmed'
      || (
        !readOnly
        && canEditLifecycleStage(
          campStatus,
          'financial',
          reachedLifecycleStage,
          campLifecycleContext,
          lifecycleEditOpts,
        )
      )
    );
  const canSubmitFinance = showFinanceSubmit
    && form.paymentSubmitStatus === 'payment_confirmed'
    && (isCancelledForFinance || isHcwReadyForFinance(payeeContact, { label: payeeLabel }))
    && !assignedHcwLoading
    && !payoutPayeeLoading
    && !submitFinanceBusy;
  const cancelledOtherPayoutsSave = mayEdit && canSaveCancelledOtherPayouts(
    campStatus,
    activeStage,
    reachedLifecycleStage,
    campLifecycleContext,
  );
  const canRejectCamps = hasPermission('camps:approve');
  const canCancelOrRefuseNow = isEdit
    && canCancelOrRefuseCamp(
      campSnapshotForAction(),
      { hasPermission, canRejectCamps },
      activeStage,
    );
  // Execution cancel = Execution Status → Cancelled by Tylo/Client (not a header Ban).
  const showCancelOrRefuse = canCancelOrRefuseNow && activeStage !== 'execution';
  const canCancelExecution = canCancelOrRefuseNow && activeStage === 'execution';
  const cancelOrRefuseAction = resolveCancelOrRefuseAction();
  const cancelOrRefuseBtnLabel = cancelOrRefuseLabel(campSnapshotForAction(), activeStage);
  const canSubmit = mayEdit && (
    cancelledOtherPayoutsSave
    || (
      isCampAdmin
        ? canEditLifecycleStage(campStatus, activeStage, reachedLifecycleStage, campLifecycleContext, lifecycleEditOpts)
        : (
          campStatus !== 'cancelled'
    && campStatus !== 'rejected'
    && canEditLifecycleStage(campStatus, activeStage, reachedLifecycleStage, campLifecycleContext, lifecycleEditOpts)
          && (activeStage !== 'assignment' || ['approved', 'executed'].includes(campStatus))
        )
    )
  )
    && (!hasNoDivisions || activeStage !== 'request')
    && (!hasNoMethods || activeStage !== 'request');

  return (
    <form ref={formRef} className="form-card camp-lifecycle-page" onSubmit={handleSubmit} autoComplete="off" data-form-type="other">
      <AutofillDecoyFields />
      <div className="camp-form-chrome">
        <div className="camp-form-chrome-start">
          <FormPageHeader title="" backTo="/camp-one/manage" />
          {campMeta?.campId ? (
            <>
              <span className="camp-form-chrome-divider" aria-hidden="true" />
              <div className="camp-form-chrome-meta" aria-label="Camp details">
                <strong>{campMeta.campId}</strong>
              </div>
            </>
          ) : null}
        </div>

        <CampLifecycleStepper
          variant="inline"
          activeStage={activeStage}
          campStatus={campStatus}
          reachedLifecycleStage={normalizeLifecycleStage(reachedLifecycleStage, 'request')}
          onSelect={(stage) => {
            if (!isEdit) return;
            const nextStage = normalizeLifecycleStage(stage, activeStage);
            if (!canVisitLifecycleStage(reachedLifecycleStage, nextStage)) {
              setError('Complete earlier stages before opening this section.');
              return;
            }
            const movingForward = lifecycleStageIndex(nextStage) > lifecycleStageIndex(activeStage);
            if (movingForward && activeStage === 'request') {
              const requestErrors = validateRequestStageForm(form);
              if (requestErrors.length) {
                setError(requestErrors[0]);
                return;
              }
            }
            setError('');
            setActiveStage(nextStage);
          }}
        />

        {isEdit && campMeta ? (
          <div className="camp-form-chrome-end">
            <span className="camp-form-chrome-divider" aria-hidden="true" />
          <div className="camp-form-header-actions">
            <WatchFollowButton entityType="camp_ops_camp" entityId={campMeta._id || id} />
            {activeStage === 'execution' ? (
              <CampRowIconButton
                icon={executorLinkCopied || String(form.executorFormStatus || '') === 'submitted' ? Check : Smartphone}
                label={
                  executorLinkBusy
                    ? 'Creating link…'
                    : executorLinkCopied
                      ? 'Secure link copied'
                      : String(form.executorFormStatus || '') === 'submitted'
                        ? 'Executor submitted — copy secure link'
                        : 'Copy field executor link'
                }
                variant={executorLinkCopied || String(form.executorFormStatus || '') === 'submitted' ? 'approve' : 'neutral'}
                disabled={executorLinkBusy}
                onClick={handleMintExecutorLink}
              />
            ) : null}
              {showCancelOrRefuse ? (
            <CampRowIconButton
                  icon={Ban}
                  label={cancelOrRefuseBtnLabel}
                  variant="refuse"
                  onClick={() => openCampActionConfirm(cancelOrRefuseAction)}
                />
              ) : null}
            <CampRowInfoMenu
              camp={campMeta}
              hasPermission={hasPermission}
              onAction={requestCampAction}
            />
              <CampRowIconButton
                icon={X}
                label="Close"
                variant="neutral"
                onClick={() => navigate('/camp-one/manage')}
              />
          </div>
      </div>
        ) : null}
        </div>

      <PageAlerts
        className="camp-form-alerts"
        items={[
          isEdit && campMeta?.doctorLowRating && {
            key: 'doctor-low-rating',
            variant: 'error',
            message: <LowRatingNotice last={campMeta.doctorLowRating} />,
          },
          infoMessage && {
            key: 'info-message',
            variant: 'info',
            message: infoMessage,
          },
          campMeta?.requestReviewStatus === 'information_requested' && {
            variant: 'warning',
            message: `Reviewer requested more information${campMeta.informationRequestNote ? `: ${campMeta.informationRequestNote}` : '.'}${mayEdit ? ' Update the request and save to resubmit for review.' : ''}`,
          },
          visibleApprovalBlockers.length > 0 && {
            variant: 'error',
            message: `Cannot approve until resolved: ${visibleApprovalBlockers.join(' ')}`,
          },
          hasNoDivisions && activeStage === 'request' && { variant: 'error', message: NO_DIVISION_MESSAGE },
          hasNoMethods && activeStage === 'request' && { variant: 'error', message: NO_METHOD_MESSAGE },
          hcwGapConflict && {
            key: 'hcw-gap-conflict',
            variant: 'warning',
            className: 'hcw-gap-alert-banner',
            message: (
              <HcwAssignmentGapAlert
                conflict={hcwGapConflict}
                proceeding={loading}
                onCancel={() => setHcwGapConflict(null)}
                onProceed={() => handleSubmit(null, { acknowledgeGapOverride: true })}
              />
            ),
          },
          isEdit && campMeta?.hcwBackoutOpen && {
            key: 'hcw-backout',
            variant: 'warning',
            message: (
              <HcwBackoutNotice
                camp={campMeta}
                campId={id}
                disabled={!canSubmit}
                onSettled={(saved) => setCampMeta((prev) => ({
                  ...prev, hcwBackout: saved?.hcwBackout || null, hcwBackoutOpen: false, updatedAt: saved?.updatedAt || prev.updatedAt,
                }))}
              />
            ),
          },
          isEdit && activeStage === 'execution' && campMeta?.lifecycleStage === 'execution' && campMeta.status === 'approved'
            && (campMeta.executorFormStatus === 'submitted' || campMeta.executorFormReopens?.length > 0) && {
            key: 'form-reopen',
            variant: 'info',
            message: (
              <FormReopenNotice
                camp={{ ...campMeta, executionDocuments: form.executionDocuments }}
                campId={id}
                disabled={!canSubmit}
                onReopened={(saved) => {
                  const patch = {
                    executorFormStatus: saved.executorFormStatus, executorSubmittedAt: saved.executorSubmittedAt, updatedAt: saved.updatedAt,
                  };
                  setForm((prev) => ({ ...prev, ...patch }));
                  setCampMeta((prev) => ({ ...prev, ...patch, executorFormReopens: saved.executorFormReopens }));
                }}
              />
            ),
          },
          isEdit && campMeta?.feedbackCheckReason && {
            key: 'feedback-check',
            variant: 'warning',
            message: (
              <FeedbackCheckNotice
                camp={campMeta}
                campId={id}
                onSettled={(saved) => setCampMeta((prev) => ({
                  ...prev, feedbackCheckReason: '', updatedAt: saved?.updatedAt || prev.updatedAt,
                }))}
              />
            ),
          },
          !hcwGapConflict && (hcwGapApprovalNotice || campMeta?.hcwGapOverridePendingApproval) && {
            key: 'hcw-gap-approval',
            variant: 'warning',
            message: hcwGapApprovalNotice
              || 'This assignment requires approval from your Reporting Manager.',
          },
          error && !hcwGapConflict && { variant: 'error', message: error },
        ].filter(Boolean)}
      />

      {isEdit && campMeta && (campMeta.source === 'email' || campMeta.source === 'whatsapp') && (
        <div className="camp-form-source-section">
          <button type="button" className="btn secondary btn-compact" onClick={() => setShowSourcePreview((o) => !o)}>
            {showSourcePreview ? 'Hide' : 'View'} original {campMeta.source}
          </button>
          {showSourcePreview && (
            <div className="form-card camp-source-preview-card">
              <pre className="camp-source-preview-text">{buildSourcePreview(campMeta) || 'No original message stored.'}</pre>
            </div>
          )}
        </div>
      )}

      {isEdit && isCampAdmin && campMeta?.status === 'executed' ? <CampFeedbackCard campId={id} /> : null}

      <CampLifecycleForm
        form={form}
        updateField={updateField}
        updateFields={updateFields}
        activeStage={activeStage}
        hideStepper
        onStageChange={(stage) => {
          if (!isEdit) return;
          setActiveStage(normalizeLifecycleStage(stage, activeStage));
        }}
        campStatus={campStatus}
        clients={clients}
        divisionOptions={divisionOptions}
        campNameOptions={campNameOptions}
        programsLoading={programsLoading}
        stageReadOnly={stageReadOnly}
        campId={isEdit ? id : null}
        onUploadDocuments={handleUploadDocuments}
        onDeleteDocument={handleDeleteExecutionDocument}
        uploadBusy={uploadBusy}
        onDownloadFinanceExport={isEdit && form.submittedToFinanceAt ? handleDownloadFinanceExport : null}
        downloadFinanceBusy={downloadFinanceBusy}
        hcwContacts={hcwContacts}
        contactsLoading={contactsLoading}
        onHcwPersonSearch={handleHcwPersonSearch}
        onHcwFiltersChange={handleHcwFiltersChange}
        clientMasterProfessions={clientMasterProfessions}
        clientMasterProfession={clientMasterProfession}
        clientMasterLoading={clientMasterLoading}
        clientMasterHcwGap={clientMasterHcwGap}
        onValidationError={setError}
        reachedLifecycleStage={reachedLifecycleStage}
        assignedHcwContact={assignedHcwContact}
        assignedHcwLoading={assignedHcwLoading}
        hcwFinanceBlockers={hcwFinanceBlockers}
        mappedConsumables={mappedConsumables}
        clientMasterRecords={clientMasterRecords}
        canSetHistoricalCampDates={canSetHistoricalCampDates()}
        isAdmin={isCampAdmin}
        canCancelExecution={canCancelExecution}
        onExecutionCancellationPick={canCancelExecution ? handleExecutionCancellationPick : null}
        addressLookup={addressLookup}
        onConfirmPayment={isEdit && canManageConfirmPayment ? handleConfirmPayment : null}
        onHoldPayment={isEdit && canManageHoldPayment ? handleHoldPayment : null}
        onReleaseHold={isEdit && canManageUnholdPayment ? handleReleaseHold : null}
        onSubmitToFinance={showFinanceSubmit ? handleSubmitToFinance : null}
        showFinanceSubmit={showFinanceSubmit}
        canSubmitFinance={canSubmitFinance}
        submitFinanceBusy={submitFinanceBusy}
        financialActionBusy={financialActionBusy}
      />

      <div className="form-actions">
        {canSubmit && (
          <button className="btn" type="submit" disabled={loading || uploadBusy}>
            {loading ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Camp'}
          </button>
        )}
        <button type="button" className="btn secondary" onClick={() => navigate('/camp-one/manage')}>
          Cancel
        </button>
      </div>

      <CampActionConfirmModal
        request={confirmRequest}
        closureDetails={confirmClosureDetails}
        onClosureDetailsChange={setConfirmClosureDetails}
        reasonDetails={confirmReasonDetails}
        onReasonDetailsChange={setConfirmReasonDetails}
        onConfirm={executeCampActionConfirm}
        onCancel={closeCampActionConfirm}
        loading={confirmLoading}
      />
      <ConfirmDialog
        open={Boolean(durationConfirm)}
        title="Camp duration"
        message={durationConfirm}
        confirmLabel="Continue"
        confirmVariant="primary"
        onCancel={() => setDurationConfirm('')}
        onConfirm={() => {
          setDurationConfirm('');
          handleSubmit(null, { durationConfirmed: true });
        }}
      />
    </form>
  );
}
