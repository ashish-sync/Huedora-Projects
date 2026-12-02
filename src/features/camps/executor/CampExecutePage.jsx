import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Calendar, Camera, Check, ChevronLeft, ChevronRight, MapPin, Save, Trash2, Upload, User, Send,
} from 'lucide-react';
import { apiUrl } from '../../../shared/config.js';
import { campExecuteApi } from './campExecuteApi.js';
import { prepareGpsSelfieForUpload } from '../utils/prepareGpsSelfieForUpload.js';
import { formatTime, normalizeTimeOfDay } from '../../../shared/dateFormat.js';
import { resolveCapturedInTime } from '../utils/resolveCapturedInTime.js';
import { GpsSelfieCapture } from './GpsSelfieCapture.jsx';
import './campExecute.css';

const TYLO_LOGO_SRC = '/brand/tylo-logo.jpg';

const STEPS = [
  { id: 'details', label: 'Camp Details' },
  { id: 'consumables', label: 'Consumables' },
  { id: 'documents', label: 'Documents' },
];

const DOC_LABELS = {
  doctor_form: 'Doctor Form (DF)',
  patient_form: 'Patient Form (PF)',
  gps_selfie: 'GPS Selfie (GS)',
  gps_selfie_out: 'GPS Selfie Out (GO)',
};

const GPS_IN = 'gps_selfie';
const GPS_OUT = 'gps_selfie_out';

function emptyConsRow() {
  return { productId: '', itemName: '', quantityUsed: '', wastage: '', unit: '', uomId: '' };
}

function hasEnteredConsumable(row) {
  return Boolean(String(row?.itemName || '').trim() || String(row?.productId || '').trim());
}

function resolveExecuteDocViewUrl(doc) {
  const raw = String(doc?.url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw) || raw.startsWith('blob:')) return raw;
  if (raw.startsWith('/api/') || raw.startsWith('/uploads')) return apiUrl(raw);
  return apiUrl(raw.startsWith('/') ? raw : `/${raw}`);
}

function readGeolocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location is not available on this device'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      () => reject(new Error('Allow location access to capture the GPS selfie')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}

function toClockHhMm(value) {
  const direct = normalizeTimeOfDay(value);
  if (direct) return direct;
  // Date / ISO instants → display clock → 24h HH:mm for draft / capture math.
  return normalizeTimeOfDay(formatTime(value)) || '';
}

function clockFromGpsContext(data, { saved, capturedAt, docType }) {
  const existing = toClockHhMm(saved);
  if (existing) return existing;
  const gpsCaptured = toClockHhMm(capturedAt);
  if (gpsCaptured) return gpsCaptured;
  const selfie = (data?.documents || []).find((d) => d.docType === docType);
  return toClockHhMm(selfie?.uploadedAt);
}

function inTimeFromContext(data) {
  const clock = clockFromGpsContext(data, {
    saved: data?.form?.inTime,
    capturedAt: data?.form?.executorGps?.capturedAt,
    docType: GPS_IN,
  });
  if (!clock) return '';
  // Re-apply cutover floor when hydrating from GPS capture / saved draft.
  return resolveCapturedInTime(clock, data?.camp?.startTime, data?.camp) || clock;
}

function outTimeFromContext(data) {
  return clockFromGpsContext(data, {
    saved: data?.form?.outTime,
    capturedAt: data?.form?.executorGpsOut?.capturedAt,
    docType: GPS_OUT,
  });
}

function applyContext(data, setters, { hydrateConsumables = false } = {}) {
  const {
    setContext, setInTime, setOutTime, setPatients, setProductCount, setConsumables, setConsumablesOn,
  } = setters;
  setContext(data);
  setInTime(inTimeFromContext(data));
  if (setOutTime) setOutTime(outTimeFromContext(data));
  setPatients(
    data?.form?.patientsScreened === '' || data?.form?.patientsScreened == null
      ? ''
      : String(data.form.patientsScreened),
  );
  setProductCount(
    data?.form?.productCount === '' || data?.form?.productCount == null
      ? ''
      : String(data.form.productCount),
  );
  const rows = Array.isArray(data?.form?.consumablesUsed) ? data.form.consumablesUsed : [];
  const entered = rows.filter(hasEnteredConsumable);
  if (hydrateConsumables) {
    setConsumablesOn(entered.length > 0);
    setConsumables(entered.length ? entered.map((row) => ({ ...row })) : [emptyConsRow()]);
  } else if (entered.length) {
    setConsumablesOn(true);
    setConsumables(entered.map((row) => ({ ...row })));
  }
}

function docForType(documents, type) {
  return (documents || []).find((d) => d.docType === type) || null;
}

export default function CampExecutePage() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [step, setStep] = useState(0);
  const [context, setContext] = useState(null);
  const [inTime, setInTime] = useState('');
  const [outTime, setOutTime] = useState('');
  const [patients, setPatients] = useState('');
  const [productCount, setProductCount] = useState('');
  const [consumables, setConsumables] = useState([]);
  const [consumablesOn, setConsumablesOn] = useState(false);
  const [gpsCaptureKind, setGpsCaptureKind] = useState('');
  const fileRefs = useRef({});

  const locked = Boolean(context?.invite?.locked);
  const camp = context?.camp;

  useEffect(() => {
    let active = true;
    setLoading(true);
    campExecuteApi.load(token)
      .then((data) => {
        if (!active) return;
        applyContext(data, {
          setContext, setInTime, setOutTime, setPatients, setProductCount, setConsumables, setConsumablesOn,
        }, { hydrateConsumables: true });
      })
      .catch((err) => {
        if (active) setError(err.message || 'This execution link is unavailable');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token]);

  const draftBody = useMemo(() => {
    const body = {
      patientsScreened: patients === '' ? '' : Number(patients),
      productCount: productCount === '' ? '' : Number(productCount),
      consumablesUsed: consumablesOn
        ? consumables
          .filter(hasEnteredConsumable)
          .map((row) => ({
            ...row,
            productId: row.productId || `free:${String(row.itemName || '').trim().toLowerCase()}`,
          }))
        : [],
    };
    if (String(inTime).trim()) body.inTime = String(inTime).trim();
    if (String(outTime).trim()) body.outTime = String(outTime).trim();
    return body;
  }, [inTime, outTime, patients, productCount, consumables, consumablesOn]);

  const detailsReady = Boolean(patients !== '' && productCount !== '');

  const gpsReady = context?.documentStatus?.[GPS_IN] === 'uploaded';
  const gpsOutReady = context?.documentStatus?.[GPS_OUT] === 'uploaded';
  const paperDocsReady = ['doctor_form', 'patient_form']
    .every((type) => context?.documentStatus?.[type] === 'uploaded');
  const docsReady = paperDocsReady && gpsReady;

  async function saveDraft({ silent = false, body, manageBusy = true } = {}) {
    if (manageBusy) setBusy(true);
    setError('');
    if (!silent) setNotice('');
    try {
      const data = await campExecuteApi.saveDraft(token, body || draftBody);
      applyContext(data, {
        setContext, setInTime, setOutTime, setPatients, setProductCount, setConsumables, setConsumablesOn,
      });
      if (!silent) setNotice('Draft saved');
      return data;
    } catch (err) {
      setError(err.message || 'Could not save draft');
      throw err;
    } finally {
      if (manageBusy) setBusy(false);
    }
  }

  async function goNext() {
    try {
      if (step === 0 && !gpsReady) {
        setError('Capture the GPS Selfie before continuing');
        return;
      }
      if (step === 1 && !detailsReady) {
        setError('Fill Patients Screened and Product Count');
        return;
      }
      await saveDraft({ silent: true });
      setGpsCaptureKind('');
      setError('');
      setNotice('');
      setStep((s) => Math.min(s + 1, STEPS.length - 1));
    } catch {
      /* error already set */
    }
  }

  async function onUpload(docType, file) {
    if (!file || locked) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      let uploadFile = file;
      let gps = null;
      let inTimeFromSelfie = '';
      let outTimeFromSelfie = '';
      if (docType === GPS_IN || docType === GPS_OUT) {
        gps = await readGeolocation();
        const capturedAt = new Date();
        const clock = toClockHhMm(capturedAt);
        if (docType === GPS_IN) {
          // In Time = max(capture clock, camp start) — early check-in floors to start.
          inTimeFromSelfie = resolveCapturedInTime(
            clock,
            camp?.startTime,
            camp?.campDate || camp,
          ) || clock;
          if (inTimeFromSelfie) setInTime(inTimeFromSelfie);
        } else {
          outTimeFromSelfie = clock;
          if (clock) setOutTime(clock);
        }
        uploadFile = await prepareGpsSelfieForUpload(file, {
          watermark: {
            campId: camp?.campId || '',
            latitude: gps.latitude,
            longitude: gps.longitude,
            capturedAt,
          },
        });
      }
      await saveDraft({
        silent: true,
        manageBusy: false,
        body: {
          ...draftBody,
          ...(inTimeFromSelfie ? { inTime: inTimeFromSelfie } : {}),
          ...(outTimeFromSelfie ? { outTime: outTimeFromSelfie } : {}),
        },
      });
      const data = await campExecuteApi.uploadDocument(token, {
        file: uploadFile,
        docType,
        ...(gps || {}),
        ...(inTimeFromSelfie ? { inTime: inTimeFromSelfie } : {}),
        ...(outTimeFromSelfie ? { outTime: outTimeFromSelfie } : {}),
      });
      applyContext(data, {
        setContext, setInTime, setOutTime, setPatients, setProductCount, setConsumables, setConsumablesOn,
      });
      if (inTimeFromSelfie && !toClockHhMm(data?.form?.inTime)) setInTime(inTimeFromSelfie);
      if (outTimeFromSelfie && !toClockHhMm(data?.form?.outTime)) setOutTime(outTimeFromSelfie);
      if (docType !== GPS_IN && docType !== GPS_OUT) {
        setNotice(`${DOC_LABELS[docType]} uploaded`);
      }
    } catch (err) {
      setError(err.message || 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteDoc(doc) {
    if (!doc || locked) return;
    setBusy(true);
    setError('');
    try {
      const data = await campExecuteApi.deleteDocument(token, doc.fileId || doc.id);
      applyContext(data, {
        setContext, setInTime, setOutTime, setPatients, setProductCount, setConsumables, setConsumablesOn,
      });
    } catch (err) {
      setError(err.message || 'Could not remove document');
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit() {
    if (!docsReady) {
      setError('Upload Doctor Form and Patient Form, and capture the GPS Selfie before submitting');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await campExecuteApi.submit(token, draftBody);
      applyContext(data, {
        setContext, setInTime, setOutTime, setPatients, setProductCount, setConsumables, setConsumablesOn,
      });
      setNotice('Execution submitted for Camp One review');
    } catch (err) {
      setError(err.message || 'Could not submit execution');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="camp-execute__center">
        <p>Loading camp execution…</p>
      </div>
    );
  }

  if (!context) {
    return (
      <div className="camp-execute__center">
        <img
          className="camp-execute__center-logo"
          src={TYLO_LOGO_SRC}
          alt="TYLO"
          width={180}
          height={62}
          decoding="async"
        />
        <p>{error || 'This execution link is unavailable.'}</p>
      </div>
    );
  }

  function renderGpsLocation(gps) {
    if (gps?.latitude == null) return null;
    const coords = `${Number(gps.latitude).toFixed(4)}, ${Number(gps.longitude).toFixed(4)}`;
    return (
      <div className="camp-execute__gps">
        <MapPin size={14} aria-hidden="true" />
        <span>{coords}</span>
        {gps.withinRadius === true ? (
          <span className="camp-execute__badge">Within {context.gps?.radiusMeters || 250} m</span>
        ) : null}
        {gps.withinRadius === false ? (
          <span className="camp-execute__status is-req">
            Outside {context.gps?.radiusMeters || 250} m
            {gps.distanceMeters != null ? ` (${gps.distanceMeters} m)` : ''}
          </span>
        ) : null}
      </div>
    );
  }

  function renderGpsSelfiePanel(kind) {
    const isOut = kind === GPS_OUT;
    const uploaded = docForType(context.documents, kind);
    const gps = isOut ? context.form?.executorGpsOut : context.form?.executorGps;
    const captureOpen = gpsCaptureKind === kind;
    const alt = isOut ? 'Check-out selfie' : 'Check-in selfie';
    const removeLabel = isOut ? 'Remove out GPS selfie' : 'Remove GPS selfie';
    return (
      <div className="camp-execute__selfie">
        {uploaded ? (
          <div className="camp-execute__selfie-result">
            <div className="camp-execute__selfie-photo-wrap">
              {uploaded.url ? (
                <img className="camp-execute__selfie-photo" src={uploaded.url} alt={alt} />
              ) : (
                <div className="camp-execute__selfie-photo camp-execute__selfie-photo--empty">
                  <Camera size={28} aria-hidden="true" />
                </div>
              )}
              {!locked ? (
                <button
                  type="button"
                  className="camp-execute__selfie-remove"
                  aria-label={removeLabel}
                  disabled={busy}
                  onClick={() => onDeleteDoc(uploaded)}
                >
                  <Trash2 size={16} />
                </button>
              ) : null}
            </div>
            {renderGpsLocation(gps)}
          </div>
        ) : captureOpen ? (
          <GpsSelfieCapture
            open
            busy={busy}
            onCancel={() => setGpsCaptureKind('')}
            onCapture={async (file) => {
              setGpsCaptureKind('');
              await onUpload(kind, file);
            }}
          />
        ) : (
          <>
            <button
              type="button"
              className="camp-execute__upload-btn"
              disabled={busy || locked}
              onClick={() => {
                setError('');
                setNotice('');
                setGpsCaptureKind(kind);
              }}
            >
              <Camera size={18} aria-hidden="true" />
              Capture GPS Selfie
            </button>
            {renderGpsLocation(gps)}
          </>
        )}
      </div>
    );
  }

  return (
    <div className={`camp-execute${step !== 1 ? ' camp-execute--fit' : ''}`}>
      <header className="camp-execute__header">
        <button
          type="button"
          className="camp-execute__icon-btn"
          aria-label="Back"
          disabled={step === 0 || locked}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
        >
          <ChevronLeft size={22} />
        </button>
        <div className="camp-execute__brand">
          <img
            className="camp-execute__brand-logo"
            src={TYLO_LOGO_SRC}
            alt="TYLO"
            width={140}
            height={48}
            decoding="async"
          />
          <span>Camp Execution</span>
        </div>
        <button
          type="button"
          className="camp-execute__icon-btn camp-execute__icon-btn--accent"
          disabled={busy || locked}
          onClick={() => saveDraft()}
          aria-label={locked ? 'Submitted' : 'Save draft'}
          title={locked ? 'Submitted' : 'Save draft'}
        >
          {locked ? <Check size={22} strokeWidth={2.25} /> : <Save size={22} strokeWidth={2.25} />}
        </button>
      </header>

      <ol className="camp-execute__steps" aria-label="Progress">
        {STEPS.map((item, index) => {
          const state = index < step ? 'is-done' : index === step ? 'is-active' : '';
          return (
            <li key={item.id} className={`camp-execute__step ${state}`}>
              <span className="camp-execute__step-marker" aria-hidden="true">
                {index < step ? '✓' : index + 1}
              </span>
              <span>{item.label}</span>
            </li>
          );
        })}
      </ol>

      <main className="camp-execute__body">
        {error ? <div className="camp-execute__error" role="alert">{error}</div> : null}
        {locked ? (
          <div className="camp-execute__success" role="status">
            Submitted for Camp One review. When all execution details are complete and saved, the camp moves to Finance &amp; Settlement.
          </div>
        ) : step > 0 && notice ? (
          <div className="camp-execute__success" role="status">{notice}</div>
        ) : null}

        {step === 0 ? (
          <>
            <section className="camp-execute__card">
              <div className="camp-execute__camp-id">
                <strong>{camp.campId}</strong>
                <span className="camp-execute__badge">Execution</span>
              </div>
              <div className="camp-execute__meta">
                <div className="camp-execute__meta-row">
                  <Calendar size={18} aria-hidden="true" color="var(--ce-brand)" />
                  <div>
                    <small>Date</small>
                    <p className="camp-execute__meta-value">{camp.campDateLabel || camp.campDate}</p>
                  </div>
                </div>
                <div className="camp-execute__meta-row">
                  <User size={18} aria-hidden="true" color="var(--ce-brand)" />
                  <div>
                    <small>Doctor</small>
                    <p className="camp-execute__meta-value">{camp.doctorName || '—'}</p>
                  </div>
                </div>
                <div className="camp-execute__meta-row">
                  <MapPin size={18} aria-hidden="true" color="var(--ce-brand)" />
                  <div>
                    <small>Clinic</small>
                    <p className="camp-execute__meta-value">{camp.clinicLabel || camp.clinicAddress || '—'}</p>
                  </div>
                </div>
              </div>
            </section>

            <section className="camp-execute__card camp-execute__card--selfie">
              <div className="camp-execute__section-title-row">
                <h2 className="camp-execute__section-title">
                  GPS Selfie
                  {' '}
                  <span className="req" aria-hidden="true">*</span>
                </h2>
                {gpsReady ? (
                  <span className="camp-execute__status is-ok">Captured</span>
                ) : null}
              </div>
              {!gpsReady && gpsCaptureKind !== GPS_IN ? (
                <p className="camp-execute__section-copy">
                  Capture a live check-in photo at the clinic. Photos from the gallery cannot be used.
                </p>
              ) : null}
              {renderGpsSelfiePanel(GPS_IN)}
            </section>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <section className="camp-execute__card">
              <h2 className="camp-execute__section-title">Execution Information</h2>
              <div className="camp-execute__fields">
                <div className="camp-execute__field">
                  <label htmlFor="ce-patients">Patients Screened <span className="req">*</span></label>
                  <input
                    id="ce-patients"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={patients}
                    disabled={locked || busy}
                    onChange={(e) => setPatients(e.target.value)}
                  />
                </div>
                <div className="camp-execute__field">
                  <label htmlFor="ce-rx">Product Count <span className="req">*</span></label>
                  <input
                    id="ce-rx"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    value={productCount}
                    disabled={locked || busy}
                    onChange={(e) => setProductCount(e.target.value)}
                  />
                </div>
              </div>
            </section>

            <section className="camp-execute__card">
              <label className="camp-execute__check">
                <input
                  type="checkbox"
                  checked={consumablesOn}
                  disabled={locked || busy}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setConsumablesOn(checked);
                    if (checked && !consumables.length) setConsumables([emptyConsRow()]);
                  }}
                />
                <span>Consumables Used</span>
              </label>
              {consumablesOn ? (
                <>
                  <div className="camp-execute__cons-list">
                    {consumables.map((row, index) => {
                      const unitLabel = String(row.unit || '').trim();
                      return (
                        <article className="camp-execute__cons-card" key={`${row.productId || 'row'}-${index}`}>
                          <div className="camp-execute__cons-item-row">
                            <label className="camp-execute__cons-field">
                              <span>Item name</span>
                              {context.consumableOptions?.length ? (
                                <select
                                  value={row.productId || ''}
                                  disabled={locked || busy}
                                  onChange={(e) => {
                                    const opt = context.consumableOptions.find((o) => o.productId === e.target.value);
                                    setConsumables((rows) => rows.map((r, i) => (
                                      i === index
                                        ? {
                                          ...r,
                                          productId: opt?.productId || '',
                                          itemName: opt?.itemName || '',
                                          unit: opt?.unit || '',
                                          uomId: opt?.uomId || '',
                                        }
                                        : r
                                    )));
                                  }}
                                >
                                  <option value="">Select item</option>
                                  {context.consumableOptions.map((opt) => (
                                    <option key={opt.productId} value={opt.productId}>{opt.itemName}</option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  value={row.itemName || ''}
                                  disabled={locked || busy}
                                  placeholder="Item name"
                                  onChange={(e) => {
                                    const name = e.target.value;
                                    setConsumables((rows) => rows.map((r, i) => (
                                      i === index
                                        ? { ...r, itemName: name, productId: name ? `free:${name.trim().toLowerCase()}` : '' }
                                        : r
                                    )));
                                  }}
                                />
                              )}
                            </label>
                            {!locked ? (
                              <button
                                type="button"
                                className="camp-execute__icon-btn camp-execute__icon-btn--danger"
                                aria-label="Remove item"
                                onClick={() => setConsumables((rows) => (
                                  rows.length <= 1
                                    ? [emptyConsRow()]
                                    : rows.filter((_, i) => i !== index)
                                ))}
                              >
                                <Trash2 size={18} />
                              </button>
                            ) : null}
                          </div>

                          <div className="camp-execute__cons-qty-row">
                            <label className="camp-execute__cons-field">
                              <span>
                                Used
                                {unitLabel ? ` (${unitLabel})` : ''}
                              </span>
                              <input
                                type="number"
                                min="0"
                                inputMode="numeric"
                                value={row.quantityUsed}
                                disabled={locked || busy}
                                placeholder="0"
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setConsumables((rows) => rows.map((r, i) => (
                                    i === index ? { ...r, quantityUsed: value } : r
                                  )));
                                }}
                              />
                            </label>
                            <label className="camp-execute__cons-field">
                              <span>
                                Wastage
                                {unitLabel ? ` (${unitLabel})` : ''}
                              </span>
                              <input
                                type="number"
                                min="0"
                                inputMode="numeric"
                                value={row.wastage}
                                disabled={locked || busy}
                                placeholder="0"
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setConsumables((rows) => rows.map((r, i) => (
                                    i === index ? { ...r, wastage: value } : r
                                  )));
                                }}
                              />
                            </label>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  {!locked ? (
                    <button
                      type="button"
                      className="camp-execute__add-btn"
                      disabled={busy}
                      onClick={() => setConsumables((rows) => [...rows, emptyConsRow()])}
                    >
                      + Add another row
                    </button>
                  ) : null}
                </>
              ) : null}
            </section>
          </>
        ) : null}

        {step === 2 ? (
          <>
          <section className="camp-execute__card">
            <h2 className="camp-execute__section-title">Upload Documents</h2>
            <div className="camp-execute__docs-row">
              {['doctor_form', 'patient_form'].map((type) => {
                const uploaded = docForType(context.documents, type);
                const status = context.documentStatus?.[type] === 'uploaded' ? 'uploaded' : 'required';
                return (
                  <div key={type} className="camp-execute__doc camp-execute__doc--tile">
                    <div className="camp-execute__doc-head camp-execute__doc-head--tile">
                      <strong>
                        {DOC_LABELS[type]}
                        {' '}
                        <span className="req">*</span>
                      </strong>
                      {status === 'uploaded' ? (
                        <span className="camp-execute__status is-ok">Uploaded</span>
                      ) : null}
                    </div>
                    {uploaded ? (
                      <div className="camp-execute__file camp-execute__file--tile camp-execute__file--actions">
                        <button
                          type="button"
                          className="camp-execute__view-btn"
                          disabled={!resolveExecuteDocViewUrl(uploaded)}
                          title={uploaded.fileName || DOC_LABELS[type]}
                          aria-label={`View ${DOC_LABELS[type]}`}
                          onClick={() => {
                            const url = resolveExecuteDocViewUrl(uploaded);
                            if (url) window.open(url, '_blank', 'noopener,noreferrer');
                          }}
                        >
                          View
                        </button>
                        {!locked ? (
                          <button
                            type="button"
                            className="camp-execute__icon-btn camp-execute__icon-btn--danger"
                            aria-label={`Remove ${DOC_LABELS[type]}`}
                            disabled={busy}
                            onClick={() => onDeleteDoc(uploaded)}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      <>
                        <input
                          ref={(el) => { fileRefs.current[type] = el; }}
                          type="file"
                          accept="application/pdf,image/*"
                          hidden
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) onUpload(type, file);
                          }}
                        />
                        <button
                          type="button"
                          className="camp-execute__upload-icon"
                          disabled={busy || locked}
                          aria-label={`Upload ${DOC_LABELS[type]}`}
                          onClick={() => fileRefs.current[type]?.click()}
                        >
                          <Upload size={22} strokeWidth={2.25} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="camp-execute__card camp-execute__card--selfie">
            <div className="camp-execute__section-title-row">
              <h2 className="camp-execute__section-title">GPS Selfie</h2>
              {gpsOutReady ? (
                <span className="camp-execute__status is-ok">Captured</span>
              ) : null}
            </div>
            {!gpsOutReady && gpsCaptureKind !== GPS_OUT ? (
              <p className="camp-execute__section-copy">
                Capture a live check-out photo at the clinic. This sets Out Time. Photos from the gallery cannot be used.
              </p>
            ) : null}
            {renderGpsSelfiePanel(GPS_OUT)}
          </section>
          </>
        ) : null}
      </main>

      <footer className="camp-execute__footer">
        {step < STEPS.length - 1 ? (
          <button
            type="button"
            className="camp-execute__btn primary"
            disabled={busy || locked}
            onClick={goNext}
          >
            Next
            <ChevronRight size={20} strokeWidth={2.5} />
          </button>
        ) : (
          <button
            type="button"
            className="camp-execute__btn primary camp-execute__btn--submit"
            disabled={busy || locked || !docsReady || !detailsReady}
            onClick={onSubmit}
          >
            <Send size={18} strokeWidth={2.25} />
            {locked ? 'Submitted' : 'Submit'}
          </button>
        )}
      </footer>
    </div>
  );
}
