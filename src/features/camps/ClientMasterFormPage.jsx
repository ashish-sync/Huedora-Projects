import { useEffect, useMemo, useRef, useState } from 'react';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import { useSuppressBrowserAutofill, AutofillDecoyFields } from '../../shared/suppressBrowserAutofill.js';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from './useCampOpsAuth.js';
import { ClientMasterCampTermsBox } from './components/ClientMasterCampTermsBox.jsx';
import { ClientMasterFormSectionFields } from './components/ClientMasterFormSections.jsx';
import { ClientMasterSectionCard } from './components/ClientMasterSectionCard.jsx';
import { PatientDataDownload } from './components/PatientDataDownload.jsx';
import { ProgramCampRequestLink } from './components/ProgramCampRequestLink.jsx';
import ClientMisStatusLine from './components/ClientMisStatusLine.jsx';
import { ClientOneAccessPanel } from './components/ClientOneAccessPanel.jsx';
import { clientMasterApi } from './campOpsApi.js';
import { programDevicesApi } from '../deviceSchedule/programDevicesApi.js';
import { clientMasterEditPath, clientMasterListPath } from './clientMasterPaths.js';
import {
  CAMP_TERMS,
  campTermsFilesFromRecord,
  campTermsFieldsFromRecord,
  combinePurchaseOrders,
  computePoTaxFields,
  createEmptyPurchaseOrder,
  emptyCampTermsFormFields,
  mergePoFilesFromServerRecord,
  normalizeCampTerms,
  poAmountInputValue,
  purchaseOrdersFromRecord,
  validateCampTermsFile,
} from './utils/clientMasterPo.js';
import {
  CLIENT_MASTER_SECTIONS,
  buildSectionPayload,
  buildSectionSummary,
  applyClientMasterServerTouch,
  restoreSectionFromSnapshot,
  validateClientMasterSection,
  validateSectionsForCreate,
} from './utils/clientMasterSections.js';
import {
  DEFAULT_BOOKING_NOTICE,
  hasValidationErrors,
  recordToForm,
} from './utils/clientMasterValidation';
import {
  parseClientMasterListResponse,
  resolveClientMasterAssignedUserEmails,
} from './utils/clientMasterCascade.js';
import {
  fetchCommercialOrgList,
  loadOrgListCache,
} from '../finance/commercialOrgMaster.js';

const emptyForm = {
  clientId: '',
  clientName: '',
  clientCode: '',
  billerOrgProfileId: '',
  billerOrgName: '',
  displayName: '',
  portalBrandImage: null,
  billingAddress: '',
  billingGstin: '',
  billingPan: '',
  billingStateName: '',
  billingStateCode: '',
  programName: '',
  campName: 'BMD',
  campType: '',
  healthcareWorker: [],
  campDuration: '4:00',
  formMasterId: '',
  formMasterName: '',
  activityFormMasterId: '',
  activityFormMasterName: '',
  digitalConsent: false,
  testReport: 'optional',
  spocName: '',
  spocNumber: '',
  spocEmail: '',
  requestTimeline: DEFAULT_BOOKING_NOTICE,
  assignedUserEmails: '',
  ...emptyCampTermsFormFields(),
  executedCampUnit: '',
  cancelledCampUnit: '',
  otUnit: '',
  minimumPatientCovered: '',
  minimumKmsCovered: '',
  extPatientUnit: '',
  kmsUnit: '',
  mappedConsumables: [],
  isActive: true,
  updatedAt: '',
};

function sectionFieldErrors(sectionId, allErrors) {
  const section = CLIENT_MASTER_SECTIONS.find((s) => s.id === sectionId);
  if (!section) return {};
  const picked = {};
  Object.entries(allErrors || {}).forEach(([key, message]) => {
    if (section.fields.includes(key)) {
      picked[key] = message;
      return;
    }
    if (sectionId === 'campTerms' && (key.startsWith('purchaseOrders') || key === 'campTermsFiles')) {
      picked[key] = message;
    }
  });
  return picked;
}

export default function ClientMasterFormPage() {
  const { id: routeId } = useParams();
  const { hasPermission, isSuperAdmin, isAdminUser } = useAuth();
  const navigate = useNavigate();
  const canCreateCompany = hasPermission('clients:create');

  const [recordId, setRecordId] = useState(routeId || '');
  const isPersisted = Boolean(recordId);
  const isEditRoute = Boolean(routeId);

  const [form, setForm] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  // "Also updated N linked records …" after a name / division / method correction.
  const [linkedNotice, setLinkedNotice] = useState('');
  const [fetching, setFetching] = useState(isEditRoute);
  const [activeSection, setActiveSection] = useState(isEditRoute ? null : 'clientInfo');
  const [editSnapshot, setEditSnapshot] = useState(null);
  const [sectionSaving, setSectionSaving] = useState(false);
  const [pendingCampTermsFiles, setPendingCampTermsFiles] = useState([]);
  const [pendingPoFiles, setPendingPoFiles] = useState({});
  const [campTermsFileBusy, setCampTermsFileBusy] = useState(false);
  const [clientMasterRecords, setClientMasterRecords] = useState([]);
  const [orgOptions, setOrgOptions] = useState(() => loadOrgListCache());
  const [fileDeleteConfirm, setFileDeleteConfirm] = useState(null);
  // Device types live in their own list on the server, but save and cancel with Program Configuration.
  const [devices, setDevices] = useState([]);
  const [savedDevices, setSavedDevices] = useState([]);
  const [devicesError, setDevicesError] = useState('');
  const assignedUsersTouchedRef = useRef(false);
  const programScopeKeyRef = useRef('');
  const formRef = useRef(null);
  useSuppressBrowserAutofill(formRef);

  useEffect(() => {
    setRecordId(routeId || '');
  }, [routeId]);

  useEffect(() => {
    let cancelled = false;
    fetchCommercialOrgList()
      .then((rows) => {
        if (!cancelled) setOrgOptions(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (!cancelled) setOrgOptions((prev) => (Array.isArray(prev) ? prev : []));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isEditRoute) return undefined;

    setFetching(true);
    clientMasterApi.get(routeId)
      .then(({ data }) => {
        setForm(recordToForm(data.data, { orgOptions }));
        setPendingCampTermsFiles([]);
        setPendingPoFiles({});
      })
      .catch((err) => {
        setError(err?.message || 'Failed to load Client Master record');
      })
      .finally(() => setFetching(false));

    return undefined;
  }, [routeId, isEditRoute, orgOptions]);

  useEffect(() => {
    if (!routeId) return undefined;
    let cancelled = false;
    setDevicesError('');
    programDevicesApi.list(routeId).then(
      (rows) => {
        if (cancelled) return;
        setDevices(rows);
        setSavedDevices(rows);
      },
      (err) => { if (!cancelled) setDevicesError(err?.message || 'Could not load device types'); },
    );
    return () => { cancelled = true; };
  }, [routeId]);

  useEffect(() => {
    if (!form.billerOrgProfileId || form.billerOrgName) return;
    const match = (orgOptions || []).find(
      (org) => String(org._id || org.id) === String(form.billerOrgProfileId),
    );
    if (!match) return;
    setForm((prev) => ({
      ...prev,
      billerOrgName: match.name || match.legalName || prev.billerOrgName || '',
    }));
  }, [orgOptions, form.billerOrgProfileId, form.billerOrgName]);

  useEffect(() => {
    const clientId = String(form.clientId || '').trim();
    const clientName = String(form.clientName || '').trim();
    if (!clientId && !clientName) {
      setClientMasterRecords([]);
      return undefined;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = clientId
          ? await clientMasterApi.listByClient(clientId, clientName ? { clientName } : undefined)
          : { data: { data: [] } };
        if (!cancelled) {
          setClientMasterRecords(parseClientMasterListResponse(res));
        }
      } catch {
        if (!cancelled) setClientMasterRecords([]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [form.clientId, form.clientName]);

  const mappedAssignedUserEmails = useMemo(
    () => resolveClientMasterAssignedUserEmails(clientMasterRecords, {
      programName: form.programName,
      campName: form.campName,
    }),
    [clientMasterRecords, form.programName, form.campName],
  );

  useEffect(() => {
    const key = [form.clientName, form.programName, form.campName].join('\0');
    if (programScopeKeyRef.current && programScopeKeyRef.current !== key) {
      assignedUsersTouchedRef.current = false;
    }
    programScopeKeyRef.current = key;
  }, [form.clientName, form.programName, form.campName]);

  function updateField(field, value) {
    setForm((prev) => {
      if (field !== 'campTerms') {
        return { ...prev, [field]: value };
      }
      const nextTerms = normalizeCampTerms(value);
      const next = { ...prev, campTerms: nextTerms };
      if (nextTerms === CAMP_TERMS.PO_BASED || nextTerms === CAMP_TERMS.AGREEMENT_BASED) {
        const orders = Array.isArray(prev.purchaseOrders) ? prev.purchaseOrders : [];
        if (!orders.length) next.purchaseOrders = [createEmptyPurchaseOrder()];
      }
      return next;
    });
    setFieldErrors((prev) => {
      if (!prev[field] && field !== 'campTerms') return prev;
      const next = { ...prev };
      delete next[field];
      delete next.purchaseOrders;
      return next;
    });
  }

  function addPurchaseOrder(row = createEmptyPurchaseOrder()) {
    setForm((prev) => {
      const orders = Array.isArray(prev.purchaseOrders) ? prev.purchaseOrders : [];
      return { ...prev, purchaseOrders: [...orders, row] };
    });
    setFieldErrors((prev) => {
      if (!prev.purchaseOrders) return prev;
      const next = { ...prev };
      delete next.purchaseOrders;
      return next;
    });
  }

  function removePurchaseOrder(poId) {
    setForm((prev) => {
      const orders = (Array.isArray(prev.purchaseOrders) ? prev.purchaseOrders : []).filter(
        (row) => row.id !== poId,
      );
      return {
        ...prev,
        purchaseOrders: orders.length ? orders : [createEmptyPurchaseOrder()],
      };
    });
    setPendingPoFiles((prev) => {
      if (!prev[poId]) return prev;
      const next = { ...prev };
      delete next[poId];
      return next;
    });
  }

  function updatePurchaseOrder(poId, field, value) {
    setForm((prev) => {
      const orders = (Array.isArray(prev.purchaseOrders) ? prev.purchaseOrders : []).map((row) => {
        if (row.id !== poId) return row;
        const next = { ...row, [field]: value };
        if (field === 'poNetValue' || field === 'poAmount' || field === 'poApplyGst18') {
          const applyNext = field === 'poApplyGst18' ? value : row.poApplyGst18 !== false;
          const entered = field === 'poApplyGst18' ? poAmountInputValue(row) : value;
          if (entered === '' || entered == null) {
            Object.assign(next, {
              poApplyGst18: applyNext,
              poNetValue: '',
              poGstAmount: 0,
              poGrossValue: '',
            });
          } else {
            Object.assign(next, computePoTaxFields(entered, applyNext));
          }
        }
        return next;
      });
      return { ...prev, purchaseOrders: orders, ...combinePurchaseOrders(orders) };
    });
    setFieldErrors((prev) => {
      const keys = Object.keys(prev).filter((key) => key.includes(poId) || key.startsWith('purchaseOrders.'));
      if (!keys.length) return prev;
      const next = { ...prev };
      keys.forEach((key) => delete next[key]);
      return next;
    });
  }

  function applySuggestion(record) {
    const nextForm = recordToForm(record, { orgOptions });
    if (record.clientId) {
      nextForm.clientId = String(record.clientId);
    }
    setForm(nextForm);
    setFieldErrors({});
    setError('');
  }

  function updateClientName(value) {
    setForm((prev) => ({
      ...prev,
      clientName: value,
      ...(canCreateCompany ? {} : { clientId: '' }),
    }));
    setFieldErrors((prev) => {
      if (!prev.clientName) return prev;
      const next = { ...prev };
      delete next.clientName;
      return next;
    });
  }

  function updateAssignedUserEmails(value) {
    assignedUsersTouchedRef.current = true;
    updateField('assignedUserEmails', value);
  }

  function sectionRequiresRecord(sectionId) {
    return ['spoc', 'commercial', 'campTerms'].includes(sectionId);
  }

  function isSectionLocked(sectionId) {
    if (activeSection && activeSection !== sectionId) return true;
    if (!isPersisted && sectionRequiresRecord(sectionId)) return true;
    return false;
  }

  function beginSectionEdit(sectionId) {
    if (isSectionLocked(sectionId) && sectionRequiresRecord(sectionId) && !isPersisted) {
      setError('Save Program Configuration first to create this record.');
      return;
    }
    if (activeSection && activeSection !== sectionId) return;
    setEditSnapshot(JSON.parse(JSON.stringify(form)));
    if (sectionId === 'spoc' && mappedAssignedUserEmails.length && !assignedUsersTouchedRef.current) {
      setForm((prev) => ({
        ...prev,
        assignedUserEmails: mappedAssignedUserEmails.join(', '),
      }));
    }
    setActiveSection(sectionId);
    setFieldErrors({});
    setError('');
  }

  function cancelSectionEdit() {
    if (editSnapshot && activeSection) {
      setForm(restoreSectionFromSnapshot(form, editSnapshot, activeSection));
      if (activeSection === 'program') setDevices(savedDevices);
      if (activeSection === 'campTerms') {
        setPendingCampTermsFiles([]);
        setPendingPoFiles({});
      }
    }
    setActiveSection(null);
    setEditSnapshot(null);
    setFieldErrors({});
  }

  async function saveDevices(savedId, clientId) {
    const ids = (rows) => rows.map((row) => row.deviceMasterId).sort().join();
    if (ids(devices) === ids(savedDevices)) return;
    try {
      await programDevicesApi.save(savedId, clientId, devices);
    } catch (err) {
      throw new Error(`Everything except Device type was saved. ${err?.message || 'Please try again.'}`);
    }
    setSavedDevices(devices);
  }

  async function uploadPendingCampFiles(savedId) {
    if (!pendingCampTermsFiles.length || !savedId) return;
    await clientMasterApi.uploadCampTermsFiles(savedId, pendingCampTermsFiles);
    setPendingCampTermsFiles([]);
  }

  async function uploadPendingPoFiles(savedId) {
    const pendingEntries = Object.entries(pendingPoFiles).filter(([, files]) => files?.length);
    if (!pendingEntries.length || !savedId) return;

    let orders = Array.isArray(form.purchaseOrders) ? form.purchaseOrders : [];
    try {
      const { data } = await clientMasterApi.get(savedId);
      orders = purchaseOrdersFromRecord(data.data);
    } catch {
      /* use form orders */
    }

    for (const [poId, files] of pendingEntries) {
      const target =
        orders.find((row) => row.id === poId)
        || orders.find((row) => String(row.poNumber || '') === String(
          (form.purchaseOrders || []).find((p) => p.id === poId)?.poNumber || '',
        ));
      if (!target?.id) continue;
      await clientMasterApi.uploadPoFiles(savedId, files, target.id);
    }
    setPendingPoFiles({});
  }

  async function handleSectionSave(sectionId) {
    const errors = !isPersisted && sectionId === 'program'
      ? validateSectionsForCreate(form)
      : validateClientMasterSection(sectionId, form);

    if (hasValidationErrors(errors)) {
      setFieldErrors(errors);
      setError('Please fix the highlighted fields');
      return;
    }

    if (!canCreateCompany && !form.clientId && (sectionId === 'clientInfo' || sectionId === 'program')) {
      setError('Select an existing company from the search list. New companies can only be created by an administrator.');
      return;
    }

    // Local draft saves before record exists
    if (!isPersisted && (sectionId === 'clientInfo' || sectionId === 'billing')) {
      setActiveSection(null);
      setEditSnapshot(null);
      setFieldErrors({});
      setError('');
      return;
    }

    setSectionSaving(true);
    setError('');
    let savedId = recordId;
    try {
      if (!isPersisted && sectionId === 'program') {
        const payload = buildSectionPayload('program', form, { forCreate: true });
        const { data } = await clientMasterApi.create(payload);
        savedId = data.data._id;
        setRecordId(savedId);
        setForm(recordToForm(data.data, { orgOptions }));
        await uploadPendingCampFiles(savedId);
        await uploadPendingPoFiles(savedId);
        await saveDevices(savedId, data.data.clientId || form.clientId);
        navigate(clientMasterEditPath(savedId), { replace: true });
      } else {
        const payload = buildSectionPayload(sectionId, form);
        const { data } = await clientMasterApi.update(savedId, payload);
        setLinkedNotice(data.data?.renamePropagation?.message || '');
        setForm(recordToForm(data.data, { orgOptions }));
        if (sectionId === 'program') {
          await saveDevices(savedId, data.data.clientId || form.clientId);
          if (!routeId) navigate(clientMasterEditPath(savedId), { replace: true });
        }

        // Company-canonical sections (Client Info / Billing): re-fetch so preview
        // summary matches live Client Master after mirror/rename.
        if (sectionId === 'clientInfo' || sectionId === 'billing' || sectionId === 'campTerms') {
          if (sectionId === 'campTerms') {
            await uploadPendingCampFiles(savedId);
            await uploadPendingPoFiles(savedId);
          }
          const { data: refreshed } = await clientMasterApi.get(savedId);
          setForm(recordToForm(refreshed.data, { orgOptions }));
        }
      }

      setActiveSection(null);
      setEditSnapshot(null);
      setFieldErrors({});
      if (sectionId === 'spoc') {
        assignedUsersTouchedRef.current = false;
        if (form.clientId) {
          try {
            const res = await clientMasterApi.listByClient(form.clientId, {
              clientName: form.clientName || undefined,
            });
            setClientMasterRecords(parseClientMasterListResponse(res));
          } catch {
            /* keep existing records */
          }
        }
      }
    } catch (err) {
      const message = err?.message || 'Failed to save section';
      const isStale =
        err?.code === 'STALE_UPDATE'
        || (err?.status === 409 && !['CONFLICT', 'PROGRAM_HAS_CAMPS'].includes(err?.code))
        || /changed elsewhere|Reload and try again/i.test(message);
      if (isStale && savedId) {
        try {
          const { data: refreshed } = await clientMasterApi.get(savedId);
          setForm(recordToForm(refreshed.data, { orgOptions }));
          setError(`${message} The form was reloaded with the latest data — review and save again.`);
          setActiveSection(null);
          setEditSnapshot(null);
          return;
        } catch {
          /* fall through to raw error */
        }
      }
      setError(message);
    } finally {
      setSectionSaving(false);
    }
  }

  async function handleCampTermsFilesSelect(fileList) {
    const files = Array.isArray(fileList) ? fileList : [];
    if (!files.length) return;

    for (const file of files) {
      const message = validateCampTermsFile(file);
      if (message) {
        setFieldErrors((prev) => ({ ...prev, campTermsFiles: message }));
        return;
      }
    }
    setFieldErrors((prev) => {
      if (!prev.campTermsFiles) return prev;
      const next = { ...prev };
      delete next.campTermsFiles;
      return next;
    });

    if (isPersisted) {
      setCampTermsFileBusy(true);
      try {
        const { data } = await clientMasterApi.uploadCampTermsFiles(recordId, files);
        setForm((prev) => applyClientMasterServerTouch({
          ...prev,
          campTermsFiles: campTermsFilesFromRecord(data.data),
        }, data.data));
        setPendingCampTermsFiles([]);
      } catch (err) {
        setFieldErrors((prev) => ({
          ...prev,
          campTermsFiles: err?.message || 'Failed to upload files',
        }));
      } finally {
        setCampTermsFileBusy(false);
      }
      return;
    }

    setPendingCampTermsFiles((prev) => [...prev, ...files]);
  }

  async function handleCampTermsFilePreview(file) {
    if (!isPersisted || (!file?.id && !file?.storedName)) return;
    try {
      const fileId = file.id || file.storedName;
      const { data: blob } = await clientMasterApi.downloadCampTermsFile(recordId, fileId);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setError(err?.message || 'Failed to open file');
    }
  }

  async function handleUploadPortalBrandImage(file) {
    if (!isPersisted || !file || !recordId) return;
    setFieldErrors((prev) => {
      if (!prev.portalBrandImage) return prev;
      const next = { ...prev };
      delete next.portalBrandImage;
      return next;
    });
    setCampTermsFileBusy(true);
    try {
      const { data } = await clientMasterApi.uploadPortalBrandImage(recordId, file);
      const row = data?.data || data;
      setForm((prev) => applyClientMasterServerTouch({
        ...prev,
        portalBrandImage: row?.portalBrandImage || null,
      }, row));
    } catch (err) {
      const message = err?.code === 'NETWORK_UPLOAD_FAILED'
        ? 'Could not reach the API. Confirm the local server is running on port 5000, then try again.'
        : (err?.message || 'Failed to upload brand image');
      setFieldErrors((prev) => ({
        ...prev,
        portalBrandImage: message,
      }));
    } finally {
      setCampTermsFileBusy(false);
    }
  }

  async function handleDeletePortalBrandImage() {
    if (!isPersisted) return;
    try {
      const { data } = await clientMasterApi.deletePortalBrandImage(recordId);
      setForm((prev) => applyClientMasterServerTouch({
        ...prev,
        portalBrandImage: null,
      }, data.data));
    } catch (err) {
      setFieldErrors((prev) => ({
        ...prev,
        portalBrandImage: err?.message || 'Failed to remove brand image',
      }));
    }
  }

  function handleCampTermsFileDelete(file) {
    if (!isSuperAdmin() || !isPersisted || !file) return;
    setFileDeleteConfirm({
      kind: 'campTerms',
      file,
      message: `Remove “${file.fileName || 'file'}”?`,
    });
  }

  async function confirmCampTermsFileDelete(file) {
    if (!isSuperAdmin() || !isPersisted || !file) return;
    setCampTermsFileBusy(true);
    try {
      const fileId = file.id || file.storedName;
      const { data } = await clientMasterApi.deleteCampTermsFile(recordId, fileId);
      setForm((prev) => applyClientMasterServerTouch({
        ...prev,
        campTermsFiles: campTermsFilesFromRecord(data.data),
      }, data.data));
    } catch (err) {
      setError(err?.message || 'Failed to remove file');
    } finally {
      setCampTermsFileBusy(false);
    }
  }

  async function handlePoFilesSelect(poId, fileList) {
    const files = Array.isArray(fileList) ? fileList : [];
    if (!poId || !files.length) return;

    for (const file of files) {
      const message = validateCampTermsFile(file);
      if (message) {
        setFieldErrors((prev) => ({ ...prev, [`purchaseOrders.${poId}.files`]: message }));
      return;
      }
    }

    if (isPersisted) {
      setCampTermsFileBusy(true);
      try {
        const { data } = await clientMasterApi.uploadPoFiles(recordId, files, poId);
        setForm((prev) => {
          const orders = mergePoFilesFromServerRecord(prev.purchaseOrders, poId, data.data);
          return applyClientMasterServerTouch({
            ...prev,
            purchaseOrders: orders,
            ...combinePurchaseOrders(orders),
          }, data.data);
        });
        setPendingPoFiles((prev) => {
          if (!prev[poId]) return prev;
          const next = { ...prev };
          delete next[poId];
          return next;
        });
      } catch (err) {
        setError(err?.message || 'Failed to upload PO files');
      } finally {
        setCampTermsFileBusy(false);
      }
      return;
    }

    setPendingPoFiles((prev) => ({
      ...prev,
      [poId]: [...(prev[poId] || []), ...files],
    }));
  }

  async function handlePoFilePreview(poId, file) {
    if (!isPersisted || !poId) return;
    try {
      const fileId = file?.id || file?.storedName;
      if (fileId) {
        const { data: blob } = await clientMasterApi.downloadPoFileById(recordId, poId, fileId);
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        return;
      }
      const { data: blob } = await clientMasterApi.downloadPoFile(recordId, poId);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      setError(err?.message || 'Failed to open PO file');
    }
  }

  function handlePoFileDelete(poId, file) {
    if (!isSuperAdmin() || !isPersisted || !poId || !file) return;
    setFileDeleteConfirm({
      kind: 'po',
      poId,
      file,
      message: `Remove “${file.fileName || 'file'}”?`,
    });
  }

  async function confirmPoFileDelete(poId, file) {
    if (!isSuperAdmin() || !isPersisted || !poId || !file) return;
    setCampTermsFileBusy(true);
    try {
      const fileId = file.id || file.storedName;
      const { data } = await clientMasterApi.deletePoFileById(recordId, poId, fileId);
      setForm((prev) => {
        const orders = mergePoFilesFromServerRecord(prev.purchaseOrders, poId, data.data);
        return applyClientMasterServerTouch({
          ...prev,
          purchaseOrders: orders,
          ...combinePurchaseOrders(orders),
        }, data.data);
      });
    } catch (err) {
      setError(err?.message || 'Failed to remove PO file');
    } finally {
      setCampTermsFileBusy(false);
    }
  }

  if (fetching) {
    return <div className="empty-state">Loading Client Master record...</div>;
  }

  return (
    <div ref={formRef} className="form-card client-master-sections" autoComplete="off" data-form-type="other">
      <AutofillDecoyFields />
      {error ? <FeedbackBanner variant="error">{error}</FeedbackBanner> : null}
      <FeedbackBanner variant="success">{linkedNotice}</FeedbackBanner>

      {!isPersisted ? (
        <p className="meta-text client-master-section-flow-hint">
          Complete Client Information and Billing locally, then save Program Configuration to create the record.
          SPOC, Commercial, and Camp Terms unlock after creation.
        </p>
      ) : null}

      {CLIENT_MASTER_SECTIONS.map((section, index) => {
        const isEditing = activeSection === section.id;
        const editLocked = isSectionLocked(section.id);
        let summary = buildSectionSummary(section.id, form);
        if (section.id === 'spoc') {
          const displayEmails = mappedAssignedUserEmails.length
            ? mappedAssignedUserEmails.join(', ')
            : (form.assignedUserEmails || '—');
          summary = summary.map((row) => (
            row.label === 'Assigned Users' ? { ...row, value: displayEmails || '—' } : row
          ));
        }
        if (section.id === 'program') {
          const names = devicesError ? devicesError : savedDevices.map((row) => row.deviceMasterName).join(', ');
          const after = summary.findIndex((row) => row.label === 'Healthcare Worker') + 1;
          summary = [...summary.slice(0, after), { label: 'Device Type', value: names || '—', span: 2 }, ...summary.slice(after)];
        }
        const sectionErrors = sectionFieldErrors(section.id, fieldErrors);

        return (
          <ClientMasterSectionCard
            key={section.id}
            step={index + 1}
            title={section.title}
            description={section.description}
            isEditing={isEditing}
            editLocked={editLocked}
            saving={sectionSaving}
            summary={summary}
            onEdit={() => beginSectionEdit(section.id)}
            onSave={() => handleSectionSave(section.id)}
            onCancel={cancelSectionEdit}
            extra={section.id === 'program' ? (
              <div className="program-config-panels">
                <ClientOneAccessPanel
                  recordId={recordId}
                  persisted={isPersisted}
                  programActive={form.isActive !== false}
                />
                {isPersisted && form.digitalConsent && isAdminUser() ? (
                  <PatientDataDownload recordId={recordId} programName={form.programName} />
                ) : null}
              </div>
            ) : section.id === 'spoc' && isPersisted ? (
              <ClientMisStatusLine recordId={recordId} />
            ) : null}
          >
            {section.id === 'campTerms' ? (
              <ClientMasterCampTermsBox
                embedded
                form={form}
                fieldErrors={sectionErrors}
                disabled={sectionSaving || campTermsFileBusy}
                pendingFiles={pendingCampTermsFiles}
                pendingPoFiles={pendingPoFiles}
                fileBusy={campTermsFileBusy}
                canDeleteFile={isSuperAdmin()}
                onFieldChange={updateField}
                onAddPurchaseOrder={addPurchaseOrder}
                onRemovePurchaseOrder={removePurchaseOrder}
                onPurchaseOrderChange={updatePurchaseOrder}
                onFilesSelect={handleCampTermsFilesSelect}
                onFilesClearPending={() => setPendingCampTermsFiles([])}
                onFilePreview={handleCampTermsFilePreview}
                onFileDelete={handleCampTermsFileDelete}
                onPoFilesSelect={handlePoFilesSelect}
                onPoFilesClearPending={(poId) => {
                  setPendingPoFiles((prev) => {
                    if (!prev[poId]) return prev;
                    const next = { ...prev };
                    delete next[poId];
                    return next;
                  });
                }}
                onPoFilePreview={handlePoFilePreview}
                onPoFileDelete={handlePoFileDelete}
              />
            ) : (
              <ClientMasterFormSectionFields
                sectionId={section.id}
                form={form}
                fieldErrors={sectionErrors}
                loading={sectionSaving}
                canCreateCompany={canCreateCompany}
                mappingEditable={isEditing}
                devices={devices}
                devicesError={devicesError}
                onDevicesChange={setDevices}
                onFieldChange={updateField}
                onClientNameChange={updateClientName}
                onSelectRecord={applySuggestion}
                onAssignedUsersChange={updateAssignedUserEmails}
                onUploadPortalBrandImage={handleUploadPortalBrandImage}
                onDeletePortalBrandImage={handleDeletePortalBrandImage}
                orgOptions={orgOptions}
                programCampRequestSlot={section.id === 'program' ? (
                  <ProgramCampRequestLink
                    compact
                    recordId={recordId}
                    persisted={isPersisted}
                    programActive={form.isActive !== false}
                    formMasterId={form.formMasterId}
                    formMasterName={form.formMasterName}
                  />
                ) : null}
              />
            )}
          </ClientMasterSectionCard>
        );
      })}

      <div className="form-actions">
        <button type="button" className="btn secondary" onClick={() => navigate(clientMasterListPath())}>
          {isPersisted ? 'Back to list' : 'Cancel'}
        </button>
      </div>

      <ConfirmDialog
        open={Boolean(fileDeleteConfirm)}
        title="Remove file?"
        message={fileDeleteConfirm?.message || ''}
        confirmLabel="Remove"
        confirmVariant="danger"
        loading={campTermsFileBusy}
        onCancel={() => {
          if (!campTermsFileBusy) setFileDeleteConfirm(null);
        }}
        onConfirm={async () => {
          const pending = fileDeleteConfirm;
          if (!pending) return;
          try {
            if (pending.kind === 'po') {
              await confirmPoFileDelete(pending.poId, pending.file);
            } else {
              await confirmCampTermsFileDelete(pending.file);
            }
          } finally {
            setFileDeleteConfirm(null);
          }
        }}
      />
    </div>
  );
}
