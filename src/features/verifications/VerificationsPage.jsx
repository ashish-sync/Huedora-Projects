import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardCheck, Link2, Pencil, Phone, Trash2, X } from 'lucide-react';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import { Link } from 'react-router-dom';
import { api, apiFetch } from '../../shared/api.js';
import { formatDateTime, todayIso } from '../../shared/dateFormat.js';

import { MODULE, FIELD } from '../../shared/labels.js';
import { useAuth } from '../../shared/auth.jsx';
import PageShell from '../../components/ui/PageShell.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import FilePicker from '../../components/ui/FilePicker.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import ModalShell from '../../components/ui/ModalShell.jsx';
import Button from '../../components/ui/Button.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';
import RowActions from '../../components/ui/RowActions.jsx';
import Skeleton from '../../components/ui/Skeleton.jsx';
import WatchFollowButton from '../notifications/WatchFollowButton.jsx';
import '../notifications/notifications.css';
import { StdDateTimeInput } from '../../components/ui/StdDateTimeInputs.jsx';

function currentPeriod() {
  return new Date().toISOString().slice(0, 7);
}

function firstDayOfMonth(periodKey = currentPeriod()) {
  return `${periodKey}-01`;
}

function periodKeyFromIso(iso) {
  if (!iso || iso.length < 7) return currentPeriod();
  return iso.slice(0, 7);
}

function toneFor(condition) {
  if (condition === 'SAFE') return 'ok';
  if (condition === 'CAUTION') return 'warn';
  return 'danger';
}

function labelFor(condition) {
  if (condition === 'SAFE') return 'Safe';
  if (condition === 'CAUTION') return 'Caution';
  return 'Danger';
}

function actionLabel(action) {
  const map = {
    MANUAL_VERIFY: 'Manual verification',
    LINK_SENT: 'Link sent',
    SELF_VERIFY: 'Self-verification',
    LINK_CANCELLED: 'Link cancelled',
    CALL_ATTEMPT: 'Call attempt',
    EDITED: 'Details edited',
    DELETED: 'Verification deleted',
  };
  return map[action] || action;
}

const ROUNDS = [
  { key: 'round1', label: 'Round 1' },
  { key: 'round2', label: 'Round 2' },
];

function doneRounds(row) {
  return ROUNDS.filter(({ key }) => row?.record?.[key]?.verifiedOn);
}

const CALL_OUTCOME_OPTIONS = [
  { value: 'NO_RESPONSE', label: 'No response' },
  { value: 'CALLBACK_LATER', label: 'Callback later' },
  { value: 'WRONG_NUMBER', label: 'Wrong number' },
  { value: 'OTHER', label: 'Other' },
];

function toDatetimeLocalValue(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

async function readGps() {
  if (!navigator.geolocation) {
    throw new Error('Geolocation is not available in this browser');
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      (err) => reject(new Error(err.message || 'Could not read GPS location')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  });
}

export default function VerificationsPage() {
  const { can, canDelete } = useAuth();
  const canWrite = can('verifications:write') || can('*');
  const canDeleteRows = canDelete();
  const showActions = canWrite || canDeleteRows;
  const [fromDate, setFromDate] = useState(() => firstDayOfMonth());
  const [toDate, setToDate] = useState(() => todayIso());
  const [appliedFrom, setAppliedFrom] = useState(() => firstDayOfMonth());
  const [appliedTo, setAppliedTo] = useState(() => todayIso());
  const [filter, setFilter] = useState('');
  const [q, setQ] = useState('');
  const [board, setBoard] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(null);
  const [verifyStep, setVerifyStep] = useState(null); // manual | link | call | edit
  const [editRounds, setEditRounds] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteScope, setDeleteScope] = useState('latest');
  const [photoFull, setPhotoFull] = useState(null);
  const [previewFull, setPreviewFull] = useState('');
  const [photoSerial, setPhotoSerial] = useState(null);
  const [previewSerial, setPreviewSerial] = useState('');
  const [extraPhotos, setExtraPhotos] = useState([]); // [{ file, preview }]
  const [gps, setGps] = useState(null);
  const [physical, setPhysical] = useState('PASS');
  const [functionality, setFunctionality] = useState('CHECKED');
  const [callRemark, setCallRemark] = useState('');
  const [callOutcome, setCallOutcome] = useState('NO_RESPONSE');
  const [callNote, setCallNote] = useState('');
  const [callbackAtLocal, setCallbackAtLocal] = useState('');
  const [currentLocation, setCurrentLocation] = useState('');
  const [zone, setZone] = useState('');
  const [custodianName, setCustodianName] = useState('');
  const [custodianContact, setCustodianContact] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkValidDays, setLinkValidDays] = useState(7);
  const [linkExpiresAt, setLinkExpiresAt] = useState('');
  const [activity, setActivity] = useState([]);
  const [busy, setBusy] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [boardEpoch, setBoardEpoch] = useState(0);
  const fullRef = useRef(null);
  const serialRef = useRef(null);
  const extraRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (appliedFrom && appliedTo && appliedFrom > appliedTo) {
        throw new Error('From date must be on or before To date');
      }
      const activePeriod = periodKeyFromIso(appliedTo);
      const params = new URLSearchParams({ periodKey: activePeriod });
      if (appliedFrom) params.set('from', appliedFrom);
      if (appliedTo) params.set('to', appliedTo);
      if (filter) params.set('condition', filter);
      const { data } = await api(`/verifications/board?${params}`);
      setBoard(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [appliedFrom, appliedTo, filter]);

  useEffect(() => {
    load();
  }, [load, boardEpoch]);

  const submitDates = (e) => {
    e?.preventDefault?.();
    if (fromDate && toDate && fromDate > toDate) {
      setError('From date must be on or before To date');
      return;
    }
    setAppliedFrom(fromDate);
    setAppliedTo(toDate);
  };

  const clearBoard = () => {
    const from = firstDayOfMonth();
    const to = todayIso();
    setFromDate(from);
    setToDate(to);
    setQ('');
    setFilter('');
    setError('');
    // Always re-apply so Clear reloads even when dates already match defaults
    setAppliedFrom(from);
    setAppliedTo(to);
    setBoardEpoch((n) => n + 1);
  };

  const rows = useMemo(() => {
    const list = board?.rows || [];
    const needle = q.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((r) => {
      const a = r.asset || {};
      const h = r.holder || {};
      return [a.deviceNameSnapshot, a.serialNumber, a.assetTag, a.custody, h.name, h.city]
        .filter(Boolean)
        .some((x) => String(x).toLowerCase().includes(needle));
    });
  }, [board, q]);

  const counts = board?.counts || { SAFE: 0, CAUTION: 0, DANGER: 0 };
  const summaryItems = [
    {
      key: 'SAFE',
      label: 'Safe',
      value: counts.SAFE || 0,
      tone: 'ok',
      active: filter === 'SAFE',
      onClick: () => setFilter(filter === 'SAFE' ? '' : 'SAFE'),
    },
    {
      key: 'CAUTION',
      label: 'Caution',
      value: counts.CAUTION || 0,
      tone: 'warn',
      active: filter === 'CAUTION',
      onClick: () => setFilter(filter === 'CAUTION' ? '' : 'CAUTION'),
    },
    {
      key: 'DANGER',
      label: 'Danger',
      value: counts.DANGER || 0,
      tone: 'danger',
      active: filter === 'DANGER',
      onClick: () => setFilter(filter === 'DANGER' ? '' : 'DANGER'),
    },
    {
      key: 'ALL',
      label: 'Medical devices',
      value: (board?.rows || []).length,
      tone: 'neutral',
    },
    {
      key: 'MANUAL',
      label: 'Manual verifications',
      value: board?.methodCounts?.manual || 0,
      tone: 'neutral',
    },
    {
      key: 'SELF',
      label: 'Self-verification links',
      value: board?.methodCounts?.selfVerify || 0,
      tone: 'neutral',
    },
  ];

  const loadActivity = async (recordId) => {
    try {
      const { data } = await api(`/verifications/records/${recordId}/activity`);
      setActivity(data || []);
    } catch {
      setActivity([]);
    }
  };

  const clearPhotoPreviews = () => {
    if (previewFull) URL.revokeObjectURL(previewFull);
    if (previewSerial) URL.revokeObjectURL(previewSerial);
    extraPhotos.forEach((p) => {
      if (p.preview) URL.revokeObjectURL(p.preview);
    });
  };

  const resetForm = (row) => {
    clearPhotoPreviews();
    setPhotoFull(null);
    setPreviewFull('');
    setPhotoSerial(null);
    setPreviewSerial('');
    setExtraPhotos([]);
    setGps(null);
    setPhysical('PASS');
    setFunctionality('CHECKED');
    setCallRemark(row?.record?.callRemark || '');
    setCallOutcome('NO_RESPONSE');
    setCallNote('');
    setCallbackAtLocal('');
    setCurrentLocation('');
    setZone('');
    setCustodianName(row?.holder?.name || '');
    setCustodianContact(row?.holder?.phone || row?.holder?.email || '');
    setLinkUrl('');
    setLinkValidDays(7);
    setLinkExpiresAt('');
    if (fullRef.current) fullRef.current.value = '';
    if (serialRef.current) serialRef.current.value = '';
    if (extraRef.current) extraRef.current.value = '';
  };

  const openStep = (row, step) => {
    setActive(row);
    setVerifyStep(step);
    resetForm(row);
    if (step === 'edit') {
      const { record } = row;
      setCustodianName(record.custodianName || '');
      setCustodianContact(record.custodianContact || '');
      setCurrentLocation(record.currentLocation || '');
      setZone(record.zone || '');
      setEditRounds(
        Object.fromEntries(
          doneRounds(row).map(({ key }) => [
            key,
            { physical: record[key].physical, functionality: record[key].functionality },
          ])
        )
      );
    }
    setError('');
    setMsg('');
    loadActivity(row.record._id);
  };

  const rowActions = (row) => {
    const roundDue = Boolean(row.condition?.nextRound);
    const verified = doneRounds(row).length > 0;
    const complete = 'Both rounds are complete for this month';
    const nothingYet = 'Nothing has been verified this month yet';
    return [
      canWrite && {
        label: 'Verify Manually',
        icon: ClipboardCheck,
        disabled: !roundDue,
        hint: roundDue ? undefined : complete,
        onClick: () => openStep(row, 'manual'),
      },
      canWrite && {
        label: 'Verify via Link',
        icon: Link2,
        disabled: !roundDue || !row.holder,
        hint: !roundDue ? complete : row.holder ? undefined : 'Assign a custodian in Asset Registry first',
        onClick: () => openStep(row, 'link'),
      },
      canWrite && { label: 'Call Logs', icon: Phone, onClick: () => openStep(row, 'call') },
      canWrite && {
        label: 'Edit',
        icon: Pencil,
        disabled: !verified,
        hint: verified ? undefined : nothingYet,
        onClick: () => openStep(row, 'edit'),
      },
      canDeleteRows && {
        label: 'Delete',
        icon: Trash2,
        danger: true,
        disabled: !verified,
        hint: verified ? undefined : nothingYet,
        onClick: () => {
          setError('');
          setMsg('');
          setDeleteScope('latest');
          setDeleteTarget(row);
        },
      },
    ];
  };

  const submitEdit = async (e) => {
    e.preventDefault();
    if (!active?.record?._id) return;
    setBusy(true);
    setError('');
    try {
      await api(`/verifications/records/${active.record._id}`, {
        method: 'PATCH',
        body: { custodianName, custodianContact, currentLocation, zone, callRemark, ...editRounds },
      });
      setMsg(`Verification updated for ${active.asset.deviceNameSnapshot || active.asset.serialNumber}.`);
      closeVerify();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async (deletionReason) => {
    if (!deleteTarget?.record?._id) return;
    setBusy(true);
    setError('');
    try {
      await api(`/verifications/records/${deleteTarget.record._id}/delete`, {
        method: 'POST',
        body: { ...deletionReasonBody(deletionReason), scope: deleteScope },
      });
      setMsg(`Verification deleted for ${deleteTarget.asset.deviceNameSnapshot || deleteTarget.asset.serialNumber}. It is due again.`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteTarget(null);
      setBusy(false);
    }
  };

  const closeVerify = () => {
    setActive(null);
    setVerifyStep(null);
    setActivity([]);
    resetForm(null);
  };

  const onPickRequiredPhoto = (slot, file) => {
    if (slot === 'full') {
      if (previewFull) URL.revokeObjectURL(previewFull);
      setPhotoFull(file || null);
      setPreviewFull(file ? URL.createObjectURL(file) : '');
    } else {
      if (previewSerial) URL.revokeObjectURL(previewSerial);
      setPhotoSerial(file || null);
      setPreviewSerial(file ? URL.createObjectURL(file) : '');
    }
  };

  const addExtraPhotos = (fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    setExtraPhotos((prev) => [
      ...prev,
      ...files.map((file) => ({ file, preview: URL.createObjectURL(file) })),
    ]);
    if (extraRef.current) extraRef.current.value = '';
  };

  const removeExtraPhoto = (idx) => {
    setExtraPhotos((prev) => {
      const next = [...prev];
      const [removed] = next.splice(idx, 1);
      if (removed?.preview) URL.revokeObjectURL(removed.preview);
      return next;
    });
  };

  const captureGps = async () => {
    setGpsBusy(true);
    setError('');
    try {
      setGps(await readGps());
    } catch (e) {
      setError(e.message);
    } finally {
      setGpsBusy(false);
    }
  };

  const submitManual = async (e) => {
    e.preventDefault();
    if (!active?.record?._id || !active.condition?.nextRound) return;
    if (!photoFull) {
      setError('Upload a full device photo');
      return;
    }
    if (!photoSerial) {
      setError('Upload a device photo with the serial number visible');
      return;
    }
    if (!gps) {
      setError('Capture GPS location before submitting');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('photoFull', photoFull);
      fd.append('photoSerial', photoSerial);
      for (const item of extraPhotos) {
        if (item.file) fd.append('photosExtra', item.file);
      }
      fd.append('latitude', String(gps.latitude));
      fd.append('longitude', String(gps.longitude));
      if (gps.accuracy != null) fd.append('accuracy', String(gps.accuracy));
      fd.append('physical', physical);
      fd.append('functionality', functionality);
      if (callRemark.trim()) fd.append('callRemark', callRemark.trim());
      if (currentLocation.trim()) fd.append('currentLocation', currentLocation.trim());
      if (zone.trim()) fd.append('zone', zone.trim());
      if (custodianName.trim()) fd.append('custodianName', custodianName.trim());
      if (custodianContact.trim()) fd.append('custodianContact', custodianContact.trim());

      const res = await apiFetch(
        `/verification-one/records/${active.record._id}/rounds/${active.condition.nextRound}`,
        {
          method: 'POST',
          body: fd,
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message || 'Verification failed');

      setMsg(
        `Round ${active.condition.nextRound} saved for ${active.asset.deviceNameSnapshot || active.asset.serialNumber}.`
      );
      closeVerify();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const sendLink = async () => {
    if (!active?.record?._id || !active.condition?.nextRound) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api(`/verifications/records/${active.record._id}/send-link`, {
        method: 'POST',
        body: {
          round: active.condition.nextRound,
          validForDays: Number(linkValidDays),
        },
      });
      const url = `${window.location.origin}/v/${data.invite.shortCode}`;
      setLinkUrl(url);
      setLinkExpiresAt(data.invite.expiresAt || '');
      setMsg(
        `Verification link sent for Round ${active.condition.nextRound} (valid ${linkValidDays} day${
          Number(linkValidDays) === 1 ? '' : 's'
        }).`
      );
      await loadActivity(active.record._id);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitCallAttempt = async (e) => {
    e.preventDefault();
    if (!active?.record?._id || !active.condition?.nextRound) return;
    if (callOutcome === 'OTHER' && !callNote.trim()) {
      setError('Add a note when outcome is Other');
      return;
    }
    let callbackAtIso;
    if (callOutcome === 'CALLBACK_LATER') {
      if (!callbackAtLocal) {
        setError('Pick a callback date and time');
        return;
      }
      const due = new Date(callbackAtLocal);
      if (Number.isNaN(due.getTime())) {
        setError('Invalid callback date and time');
        return;
      }
      if (due.getTime() <= Date.now()) {
        setError('Callback reminder must be in the future');
        return;
      }
      callbackAtIso = due.toISOString();
    }

    setBusy(true);
    setError('');
    try {
      const { data } = await api(`/verifications/records/${active.record._id}/call-attempt`, {
        method: 'POST',
        body: {
          round: active.condition.nextRound,
          outcome: callOutcome,
          note: callNote.trim() || undefined,
          callbackAt: callbackAtIso,
        },
      });
      setCallRemark(data?.callRemark || '');
      setCallNote('');
      setCallbackAtLocal('');
      setMsg(
        callOutcome === 'CALLBACK_LATER'
          ? 'Call attempt saved. Reminder will appear in Notifications at the scheduled time.'
          : 'Call attempt saved.'
      );
      await loadActivity(active.record._id);
      await load();
      setActive((prev) =>
        prev
          ? {
              ...prev,
              record: {
                ...prev.record,
                callRemark: data?.callRemark || prev.record.callRemark,
                callbackAt: data?.callbackAt ?? prev.record.callbackAt,
              },
            }
          : prev
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!linkUrl) return;
    try {
      await navigator.clipboard.writeText(linkUrl);
      setMsg('Verification link copied to clipboard');
    } catch {
      setError('Could not copy link');
    }
  };

  const trail = verifyStep === 'call' ? activity.filter((a) => a.action === 'CALL_ATTEMPT') : activity;
  const deletable = doneRounds(deleteTarget);

  return (
    <PageShell
      className="vf-page"
      breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: MODULE.ASSET_VERIFICATION }]}
      title={MODULE.ASSET_VERIFICATION}
    >
      {error && !active && (
        <FeedbackBanner variant="error">{error}</FeedbackBanner>
      )}
      {msg && !active && (
        <FeedbackBanner variant="info">{msg}</FeedbackBanner>
      )}

      {active && canWrite && (
        <ModalShell
          onClose={closeVerify}
          titleId="vf-modal-title"
          overlayClassName="vf-modal-backdrop"
          panelClassName="vf-modal card"
        >
            <div className="vf-verify-head">
              <div className="vf-verify-head-copy">
                <h2 id="vf-modal-title">
                  {verifyStep === 'call'
                    ? 'Call logs'
                    : verifyStep === 'edit'
                      ? 'Edit verification'
                      : `Round ${active.condition.nextRound} · ${active.asset.deviceNameSnapshot || 'Asset'}`}
                </h2>
                <p className="muted">
                  {active.asset.serialNumber || '-'}
                  {active.holder?.name ? ` · ${active.holder.name}` : ''}
                </p>
              </div>
              <div className="vf-verify-head-actions">
                <WatchFollowButton
                  entityType="VerificationRecord"
                  entityId={active.record?._id}
                />
                <button type="button" className="btn secondary btn-compact" onClick={closeVerify}>
                  Close
                </button>
              </div>
            </div>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            {verifyStep === 'edit' && (
              <form className="vf-verify-form" onSubmit={submitEdit}>
                <p className="muted">
                  Photos, GPS, date and who verified stay as recorded. If those are wrong, delete the round and verify again.
                </p>
                {doneRounds(active).map(({ key, label }) => (
                  <section key={key} className="vf-form-section">
                    <div className="vf-form-section-head">
                      <h3>{label}</h3>
                      <p className="muted">Verified {formatDateTime(active.record[key].verifiedOn)}</p>
                    </div>
                    <div className="vf-verify-grid">
                      <div className="field">
                        <label htmlFor={`vf-edit-${key}-physical`}>Physical condition</label>
                        <AdaptiveSelect
                          id={`vf-edit-${key}-physical`}
                          value={editRounds[key]?.physical}
                          onChange={(e) =>
                            setEditRounds((prev) => ({ ...prev, [key]: { ...prev[key], physical: e.target.value } }))
                          }
                        >
                          <option value="PASS">Pass</option>
                          <option value="FAIL">Fail</option>
                        </AdaptiveSelect>
                      </div>
                      <div className="field">
                        <label htmlFor={`vf-edit-${key}-functionality`}>Functionality</label>
                        <AdaptiveSelect
                          id={`vf-edit-${key}-functionality`}
                          value={editRounds[key]?.functionality}
                          onChange={(e) =>
                            setEditRounds((prev) => ({ ...prev, [key]: { ...prev[key], functionality: e.target.value } }))
                          }
                        >
                          <option value="CHECKED">Checked</option>
                          <option value="NOT_CHECKED">Not checked</option>
                        </AdaptiveSelect>
                      </div>
                    </div>
                  </section>
                ))}
                <section className="vf-form-section">
                  <div className="vf-form-section-head">
                    <h3>Custodian &amp; place</h3>
                  </div>
                  <div className="vf-verify-grid">
                    {[
                      ['Custodian name', custodianName, setCustodianName],
                      ['Custodian contact', custodianContact, setCustodianContact],
                      ['Current location', currentLocation, setCurrentLocation],
                      ['Zone / area', zone, setZone],
                    ].map(([label, value, onValue]) => (
                      <div key={label} className="field">
                        <label htmlFor={`vf-edit-${label}`}>{label}</label>
                        <input
                          id={`vf-edit-${label}`}
                          value={value}
                          maxLength={200}
                          onChange={(e) => onValue(e.target.value)}
                        />
                      </div>
                    ))}
                    <div className="field vf-span-2">
                      <label htmlFor="vf-edit-remarks">Remarks</label>
                      <textarea
                        id="vf-edit-remarks"
                        value={callRemark}
                        maxLength={1000}
                        onChange={(e) => setCallRemark(e.target.value)}
                        rows={2}
                      />
                    </div>
                  </div>
                </section>
                <div className="vf-verify-actions">
                  <button className="btn" type="submit" disabled={busy}>
                    {busy ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </form>
            )}

            {verifyStep === 'call' && !active.condition.nextRound && (
              <p className="muted">Both rounds are complete for this month, so there is no call to log.</p>
            )}

            {verifyStep === 'call' && active.condition.nextRound && (
              <form className="vf-link-panel" onSubmit={submitCallAttempt}>
                {callRemark && (
                  <div className="vf-link-holder">
                    <span className="sv-label">Last call remark</span>
                    <span>{callRemark}</span>
                  </div>
                )}
                <div className="field">
                  <label>Outcome</label>
                  <AdaptiveSelect value={callOutcome} onChange={(e) => setCallOutcome(e.target.value)}>
                    {CALL_OUTCOME_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </AdaptiveSelect>
                </div>
                {callOutcome === 'CALLBACK_LATER' && (
                  <div className="field">
                    <label>Callback date &amp; time *</label>
                    <StdDateTimeInput
                     
                      value={callbackAtLocal}
                      min={toDatetimeLocalValue(new Date(Date.now() + 60_000))}
                      onChange={(e) => setCallbackAtLocal(e.target.value)}
                      required
                    />
                    <p className="muted" style={{ margin: '6px 0 0', fontSize: '0.8rem' }}>
                      A reminder will appear under Notifications at this time.
                    </p>
                  </div>
                )}
                <div className="field">
                  <label>{callOutcome === 'OTHER' ? 'Note *' : 'Note'}</label>
                  <textarea
                    value={callNote}
                    onChange={(e) => setCallNote(e.target.value)}
                    rows={3}
                    placeholder={
                      callOutcome === 'CALLBACK_LATER'
                        ? 'e.g. try after 5pm'
                        : callOutcome === 'OTHER'
                          ? 'Describe the call result'
                          : 'Optional detail'
                    }
                  />
                </div>
                <div className="vf-verify-actions">
                  <button className="btn" type="submit" disabled={busy}>
                    {busy ? 'Saving…' : 'Save call attempt'}
                  </button>
                </div>
              </form>
            )}

            {verifyStep === 'manual' && (
              <form className="vf-verify-form" onSubmit={submitManual}>
                <section className="vf-form-section">
                  <div className="vf-form-section-head">
                    <h3>Photos</h3>
                    <p className="muted">Full device and serial photos are required. Extra photos are optional.</p>
                  </div>
                  <div className="vf-photo-pair">
                    <div className="field">
                      <label>Full device photo *</label>
                      <p className="muted vf-photo-hint">Entire device in frame, clearly visible.</p>
                      <FilePicker
                        ref={fullRef}
                        accept="image/*"
                        capture="environment"
                        required
                        onChange={(e) => onPickRequiredPhoto('full', e.target.files?.[0] || null)}
                      />
                      {previewFull && (
                        <img src={previewFull} alt="Full device preview" className="vf-photo-preview" />
                      )}
                    </div>
                    <div className="field">
                      <label>Serial number photo *</label>
                      <p className="muted vf-photo-hint">Close-up where the serial can be read.</p>
                      <FilePicker
                        ref={serialRef}
                        accept="image/*"
                        capture="environment"
                        required
                        onChange={(e) => onPickRequiredPhoto('serial', e.target.files?.[0] || null)}
                      />
                      {previewSerial && (
                        <img
                          src={previewSerial}
                          alt="Serial number preview"
                          className="vf-photo-preview"
                        />
                      )}
                    </div>
                  </div>
                  <div className="field">
                    <label>Additional photos</label>
                    <p className="muted vf-photo-hint">Optional. Add damage, packaging, or other views.</p>
                    <FilePicker
                      ref={extraRef}
                      accept="image/*"
                      capture="environment"
                      multiple
                      onChange={(e) => addExtraPhotos(e.target.files)}
                    />
                    {extraPhotos.length > 0 && (
                      <div className="vf-photo-extra-grid">
                        {extraPhotos.map((item, idx) => (
                          <div key={`${item.preview}-${idx}`} className="vf-photo-extra-item">
                            <img src={item.preview} alt={`Extra ${idx + 1}`} className="vf-photo-preview" />
                            <button
                              type="button"
                              className="btn secondary btn-compact"
                              onClick={() => removeExtraPhoto(idx)}
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                <section className="vf-form-section">
                  <div className="vf-form-section-head">
                    <h3>Location</h3>
                    <p className="muted">Capture GPS at the verification site.</p>
                  </div>
                  <div className="field">
                    <label>GPS *</label>
                    <div className="vf-gps-box">
                      <button type="button" className="btn secondary" disabled={gpsBusy} onClick={captureGps}>
                        {gpsBusy ? 'Locating…' : gps ? 'Refresh GPS' : 'Capture GPS'}
                      </button>
                      {gps ? (
                        <code className="mono-sm vf-gps-coords">
                          {gps.latitude.toFixed(5)}, {gps.longitude.toFixed(5)}
                        </code>
                      ) : (
                        <span className="muted">Not captured</span>
                      )}
                    </div>
                  </div>
                </section>

                <section className="vf-form-section">
                  <div className="vf-form-section-head">
                    <h3>Condition</h3>
                  </div>
                  <div className="vf-verify-grid">
                    <div className="field">
                      <label>Physical condition</label>
                      <AdaptiveSelect value={physical} onChange={(e) => setPhysical(e.target.value)}>
                        <option value="PASS">Pass</option>
                        <option value="FAIL">Fail</option>
                      </AdaptiveSelect>
                    </div>
                    <div className="field">
                      <label>Functionality</label>
                      <AdaptiveSelect value={functionality} onChange={(e) => setFunctionality(e.target.value)}>
                        <option value="CHECKED">Checked</option>
                        <option value="NOT_CHECKED">Not checked</option>
                      </AdaptiveSelect>
                    </div>
                  </div>
                </section>

                <section className="vf-form-section">
                  <div className="vf-form-section-head">
                    <h3>Custodian &amp; place</h3>
                  </div>
                  <div className="vf-verify-grid">
                    <div className="field">
                      <label>Custodian name</label>
                      <input
                        value={custodianName}
                        onChange={(e) => setCustodianName(e.target.value)}
                        placeholder="Who has the device"
                      />
                    </div>
                    <div className="field">
                      <label>Custodian contact</label>
                      <input
                        value={custodianContact}
                        onChange={(e) => setCustodianContact(e.target.value)}
                        placeholder="Phone or email"
                      />
                    </div>
                    <div className="field">
                      <label>Current location</label>
                      <input
                        value={currentLocation}
                        onChange={(e) => setCurrentLocation(e.target.value)}
                        placeholder="City or site"
                      />
                    </div>
                    <div className="field">
                      <label>Zone / area</label>
                      <input
                        value={zone}
                        onChange={(e) => setZone(e.target.value)}
                        placeholder="Optional"
                      />
                    </div>
                    <div className="field vf-span-2">
                      <label>Remarks</label>
                      <textarea
                        value={callRemark}
                        onChange={(e) => setCallRemark(e.target.value)}
                        rows={2}
                        placeholder="Optional notes from this check"
                      />
                    </div>
                  </div>
                </section>

                <div className="vf-verify-actions">
                  <button className="btn" type="submit" disabled={busy}>
                    {busy ? 'Saving…' : `Submit Round ${active.condition.nextRound}`}
                  </button>
                </div>
              </form>
            )}

            {verifyStep === 'link' && (
              <div className="vf-link-panel">
                <div className="vf-link-holder">
                  <span className="sv-label">Asset holder</span>
                  <strong>{active.holder?.name}</strong>
                  <span className="muted">
                    {[active.holder?.email, active.holder?.phone, active.holder?.city].filter(Boolean).join(' · ')}
                  </span>
                </div>
                {active.pendingLink && !linkUrl && (
                  <p className="muted">
                    Link already sent{' '}
                    {active.pendingLink.sentAt
                      ? formatDateTime(active.pendingLink.sentAt)
                      : ''}
                    {active.pendingLink.expiresAt
                      ? ` · expires ${formatDateTime(active.pendingLink.expiresAt)}`
                      : ''}
                    . Generate a new link below to replace it.
                  </p>
                )}
                <div className="field vf-link-validity">
                  <label htmlFor="vf-link-valid-days">Link valid for</label>
                  <AdaptiveSelect
                    id="vf-link-valid-days"
                    value={linkValidDays}
                    onChange={(e) => setLinkValidDays(Number(e.target.value))}
                    disabled={busy}
                  >
                    <option value={1}>1 day</option>
                    <option value={3}>3 days</option>
                    <option value={7}>7 days</option>
                    <option value={14}>14 days</option>
                    <option value={30}>30 days</option>
                  </AdaptiveSelect>
                </div>
                <div className="vf-verify-actions">
                  <button className="btn" type="button" disabled={busy} onClick={sendLink}>
                    {busy ? 'Sending…' : linkUrl ? 'Regenerate link' : 'Generate secure link'}
                  </button>
                </div>
                {linkUrl && (
                  <div className="vf-link-copy">
                    <code className="mono-sm">{linkUrl}</code>
                    <button type="button" className="btn secondary btn-compact" onClick={copyLink}>
                      Copy link
                    </button>
                  </div>
                )}
                <p className="muted vf-link-expiry">
                  {linkExpiresAt
                    ? `Expires ${formatDateTime(linkExpiresAt)} (${linkValidDays} day${
                        Number(linkValidDays) === 1 ? '' : 's'
                      }).`
                    : `Link will expire after ${linkValidDays} day${
                        Number(linkValidDays) === 1 ? '' : 's'
                      }.`}
                </p>
              </div>
            )}

            {verifyStep === 'call' && !trail.length && <p className="muted">No calls logged this month.</p>}
            {trail.length > 0 && (
              <div className="vf-activity">
                <p className="section-label">{verifyStep === 'call' ? 'Calls made' : 'Audit trail'}</p>
                <ul className="vf-activity-list">
                  {trail.map((a) => (
                    <li key={a._id}>
                      <strong>{verifyStep === 'call' && a.round ? `Round ${a.round}` : actionLabel(a.action)}</strong>
                      <span className="muted">{a.message}</span>
                      <span className="mono-sm muted">
                        {a.actorName || a.actorEmail || 'System'} · {formatDateTime(a.at)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
        </ModalShell>
      )}

      <div
        className="vf-summary module-dash-kpis"
        role="group"
        aria-label="Verification summary"
        data-count={summaryItems.length}
      >
        {summaryItems.map((item) => {
          const Comp = item.onClick ? 'button' : 'div';
          return (
            <Comp
              key={item.key}
              type={item.onClick ? 'button' : undefined}
              className={`module-kpi vf-summary-card tone-${item.tone}${item.active ? ' is-active' : ''}${
                item.onClick ? ' is-clickable' : ''
              }`}
              onClick={item.onClick}
            >
              <strong>{item.value}</strong>
              <span>{item.label}</span>
            </Comp>
          );
        })}
      </div>

      <form
        className="vf-board-toolbar master-filter-shell"
        aria-label="Verification board filters"
        onSubmit={submitDates}
      >
        <div className="vf-board-search master-filter-main">
          <MasterSearchField
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search asset, serial, custodian, city…"
            aria-label="Search verification board"
          />
          {filter ? (
            <button type="button" className="filter-chip" onClick={() => setFilter('')}>
              {labelFor(filter)}
              <X size={12} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="vf-toolbar-controls">
          <label className="vf-toolbar-field">
            <span>From</span>
            <DateInput
              hideLabel
              aria-label="From date"
              value={fromDate}
              max={toDate || undefined}
              disabled={loading}
              onChange={setFromDate}
            />
          </label>

          <label className="vf-toolbar-field">
            <span>To</span>
            <DateInput
              hideLabel
              aria-label="To date"
              value={toDate}
              min={fromDate || undefined}
              disabled={loading}
              onChange={setToDate}
            />
          </label>

          <div className="vf-toolbar-actions master-filter-actions">
            <Button type="submit" loading={loading}>
              {loading ? 'Loading…' : 'Submit'}
            </Button>
            <Button
              variant="secondary"
              type="button"
              disabled={loading}
              onClick={clearBoard}
            >
              Clear
            </Button>
          </div>
        </div>
      </form>

      <section className="vf-board card card--flush">
        <div className="vf-table-wrap">
          <table className="vf-table">
            <thead>
              <tr>
                <th>Condition</th>
                <th>{FIELD.ASSET_NAME}</th>
                <th>Serial</th>
                <th>Custodian</th>
                <th>Rounds</th>
                <th>Last verified</th>
                <th>Reason</th>
                {showActions && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length ? (
                Array.from({ length: 5 }).map((_, r) => (
                  <tr key={`skeleton-${r}`}>
                    <td style={{ padding: '12px 14px' }}><Skeleton width="60px" height="22px" borderRadius="999px" /></td>
                    <td style={{ padding: '12px 14px' }}><Skeleton width="80%" height="15px" /><Skeleton width="45%" height="12px" style={{ marginTop: '4px' }} /></td>
                    <td style={{ padding: '12px 14px' }}><Skeleton width="70%" height="14px" /></td>
                    <td style={{ padding: '12px 14px' }}><Skeleton width="75%" height="14px" /><Skeleton width="50%" height="12px" style={{ marginTop: '4px' }} /></td>
                    <td style={{ padding: '12px 14px' }}><Skeleton width="50px" height="20px" /></td>
                    <td style={{ padding: '12px 14px' }}><Skeleton width="80px" height="14px" /></td>
                    <td style={{ padding: '12px 14px' }}><Skeleton width="90%" height="14px" /></td>
                    {showActions && <td style={{ padding: '12px 14px' }}><Skeleton width="60px" height="28px" /></td>}
                  </tr>
                ))
              ) : (
                rows.map((row) => (
                <tr key={row.asset._id}>
                  <td>
                    <span className={`badge tone-${toneFor(row.condition.condition)}`}>
                      {labelFor(row.condition.condition)}
                    </span>
                  </td>
                  <td>
                    <div className="vf-device-cell">
                      <strong>{row.asset.deviceNameSnapshot || '-'}</strong>
                      <span className="muted mono-sm">{row.asset.assetTag}</span>
                    </div>
                  </td>
                  <td className="mono-sm">{row.asset.serialNumber || '-'}</td>
                  <td>
                    <div>{row.holder?.name || '-'}</div>
                    {row.holder?.city && <span className="muted mono-sm">{row.holder.city}</span>}
                  </td>
                  <td>
                    <span className="vf-rounds">
                      <span className={row.condition.round1Done ? 'is-done' : ''}>R1</span>
                      <span className={row.condition.round2Done ? 'is-done' : ''}>R2</span>
                    </span>
                    {row.pendingLink && (
                      <span className="badge tone-info" style={{ marginLeft: 6 }}>
                        Link sent
                      </span>
                    )}
                  </td>
                  <td className="mono-sm">
                    {row.condition.lastVerifiedAt
                      ? formatDateTime(row.condition.lastVerifiedAt)
                      : '-'}
                  </td>
                  <td className="muted vf-reason">{row.condition.reason}</td>
                  {showActions && (
                    <td>
                      <RowActions
                        menu
                        subject={row.asset.deviceNameSnapshot || row.asset.serialNumber || 'asset'}
                        items={rowActions(row)}
                      />
                    </td>
                  )}
                </tr>
              ))
              )}
              {!loading && !rows.length && (
                <tr>
                  <td colSpan={showActions ? 8 : 7}>
                    <div className="vf-empty">
                      <strong>No Medical Devices due for verification</strong>
                      <p className="muted">
                        Medical Devices with Asset Status Tylo Office, Agreement Signed, or
                        Not Initiated appear here. Register them in {MODULE.ASSET_INVENTORY} and assign
                        custodians from {MODULE.CONTACT_DIRECTORY}.
                      </p>
                      <Link className="btn secondary" to="/asset-one">
                        Open {MODULE.ASSET_INVENTORY}
                      </Link>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this verification?"
        message={
          deleteTarget
            ? `${deletable.length > 1 && deleteScope === 'all' ? 'Round 1 and Round 2' : deletable.at(-1)?.label} of “${
                deleteTarget.asset.deviceNameSnapshot || deleteTarget.asset.serialNumber || 'this asset'
              }” will be removed and become due again. The device stays in Asset One.`
            : ''
        }
        details={
          deletable.length > 1 ? (
            <div className="field">
              <label htmlFor="vf-delete-scope">What to delete</label>
              <AdaptiveSelect
                id="vf-delete-scope"
                value={deleteScope}
                onChange={(e) => setDeleteScope(e.target.value)}
                disabled={busy}
              >
                <option value="latest">Round 2 only</option>
                <option value="all">Both rounds</option>
              </AdaptiveSelect>
            </div>
          ) : null
        }
        confirmLabel="Delete verification"
        loading={busy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageShell>
  );
}
