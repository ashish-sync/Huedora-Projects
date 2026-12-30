/**
 * Six-step Activity Form (programmes with digital consent): Reach, Selfie, Consent, Patients, Items, End.
 * One screen per task with one main button at the bottom. Data and uploads live in CampExecutePage.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays, Camera, Check, Eye, MapPin, Navigation, Plus, RotateCcw, Send, Trash2, Upload, UserRound,
} from 'lucide-react';
import { formatTime } from '../../../shared/dateFormat.js';
import { compressImageFile } from '../../../shared/imageCompression.js';
import { campExecuteApi } from './campExecuteApi.js';
import { LockedNote } from './FormStateNotes.jsx';
import { setWaitLimit } from './waitLimit.js';
import { ConsentStep, isAgreed, PatientsStep } from './SixStepConsent.jsx';
import {
  Card, Done, Field, FormStatus, HeldNotice, LinkButton, MainButton, Notice, Shell, SideButton, Stepper,
} from './sixStepParts.jsx';
import { useAutoSave } from './useAutoSave.js';
import { useSelfieCamera } from './useSelfieCamera.js';
import './sixStep.css';

const RADIUS_M = 250;
/** Photos of paper stay readable at this size and go through on a weak network. */
export const SMALL_PHOTO_BYTES = 500 * 1024;
const hasCoords = (place) => [place?.latitude, place?.longitude].every((n) => n != null && n !== '' && Number.isFinite(Number(n)));
const distanceText = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);

function metresBetween(a, b) {
  const rad = (n) => (Number(n) * Math.PI) / 180;
  const across = Math.sin(rad(b.longitude - a.longitude) / 2) ** 2 * Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude));
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 + across;
  return 12742000 * Math.asin(Math.sqrt(h));
}

/** Where to open the form again: the first step that still needs something. */
const isFilled = (row) => String(row.quantityUsed ?? '') !== '' && String(row.wastage ?? '') !== '';

/** One row for each consumable mapped to the programme, with anything already entered. */
function mappedRows(options, saved) {
  return options.map((option) => {
    const row = saved.find((item) => item.productId === option.productId);
    return { ...option, quantityUsed: row?.quantityUsed ?? '', wastage: row?.wastage ?? '0' };
  });
}

export function firstOpenStep({ selfieReady, fieldConsent, productCount, items = [] }) {
  if (!selfieReady) return 1;
  if (!isAgreed(fieldConsent.campConsent)) return 3;
  if (fieldConsent.patients.some((patient) => !patient.complete)) return 4;
  // New camps start with a product count of 0, so 0 alone does not mean Items was filled.
  if (items.length ? items.some((row) => !isFilled(row)) : !(Number(productCount) > 0)) return 4;
  return 6;
}

function ReachStep({ camp, onNext }) {
  const place = hasCoords(camp) ? `${camp.latitude},${camp.longitude}` : [camp.clinicName, camp.clinicAddress].filter(Boolean).join(', ');
  return (
    <Shell step={1} foot={<MainButton onClick={onNext}>I have reached</MainButton>}>
      <img className="six-step__logo" src="/brand/tylo-logo-small.png" alt="TYLO" width={120} height={41} decoding="async" />
      <Card>
        <div>
          <h2 className="six-step__clinic">{camp.clinicName || camp.clinicLabel || 'Clinic'}</h2>
          {camp.clinicAddress ? <p className="six-step__text">{camp.clinicAddress}</p> : null}
        </div>
        {place ? (
          <a className="six-step__btn is-side" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`} target="_blank" rel="noopener noreferrer">
            <Navigation size={20} aria-hidden="true" /><span>Get directions</span>
          </a>
        ) : null}
        <div className="six-step__fact">
          <CalendarDays size={20} aria-hidden="true" />
          <div><strong>{camp.campDateLabel || camp.campDate}</strong>{camp.startTime ? <p className="six-step__text">Starts at {formatTime(camp.startTime)}</p> : null}</div>
        </div>
        <div className="six-step__fact">
          <UserRound size={20} aria-hidden="true" />
          <div><strong>{camp.doctorName || 'Doctor not added'}</strong><p className="six-step__text">Camp {camp.campId}</p></div>
        </div>
      </Card>
      <Card title="Keep these ready">
        <ul className="six-step__ticks">
          <li>Camera and location switched on</li>
          <li>WhatsApp number of the doctor or other person agreeing</li>
          <li>Doctor Form and Patient Form</li>
        </ul>
      </Card>
    </Shell>
  );
}

/** Live camera screen for the check-in and check-out selfies. */
function SelfieCamera({ step, title, camp, busy, readLocation, onBack, close, onCapture }) {
  const { videoRef, starting, snapping, camError, snap, retry } = useSelfieCamera(true);
  const [away, setAway] = useState(null);
  const [located, setLocated] = useState('');

  // Looking for the location early also makes the capture itself quicker.
  useEffect(() => {
    let active = true;
    readLocation().then((here) => {
      if (!active) return;
      setLocated('on');
      if (hasCoords(camp)) setAway(metresBetween(here, camp));
    }).catch(() => { if (active) setLocated('off'); });
    return () => { active = false; };
  }, [camp, readLocation]);

  const chip = { '': 'Finding location…', off: 'Turn on location', on: 'Location found' }[located];
  const far = away != null && away > RADIUS_M;
  return (
    <Shell
      step={step}
      title={title}
      onBack={onBack}
      close={close}
      foot={camError
        ? <MainButton icon={RotateCcw} onClick={retry}>Try again</MainButton>
        : <MainButton icon={Camera} working={(snapping || busy) ? 'Saving selfie…' : starting ? 'Starting camera…' : ''} onClick={() => snap(onCapture)}>Take selfie</MainButton>}
    >
      {camError ? <Notice title="Camera is not working"><p>Allow camera and location for this page in your browser settings.</p></Notice> : null}
      <div className="six-step__camera">
        <video ref={videoRef} playsInline muted autoPlay hidden={Boolean(camError)} />
        {camError ? <Camera size={44} aria-hidden="true" /> : <span className="six-step__oval" aria-hidden="true" />}
        <span className={`six-step__chip${far || located === 'off' ? ' is-warn' : ''}`} role="status">
          <MapPin size={16} aria-hidden="true" />
          {away == null ? chip : far ? `${distanceText(away)} from the clinic` : 'At the clinic'}
        </span>
      </div>
      {!camError ? <p className="six-step__text is-centre">Fit your face in the oval. Live photo only.</p> : null}
    </Shell>
  );
}

function SelfieStep({ camp, selfie, held, gps, inTime, busy, readLocation, onUpload, onRetryHeld, onDeleteDoc, onBack, onNext }) {
  if (!selfie.url && !held) {
    return <SelfieCamera step={2} camp={camp} busy={busy} readLocation={readLocation} onBack={onBack} onCapture={(file) => onUpload('gps_selfie', file)} />;
  }
  const far = gps?.withinRadius === false;
  const retake = () => onDeleteDoc(selfie.doc || { docType: 'gps_selfie', fileId: 'local:gps_selfie' });
  return (
    <Shell
      step={2}
      onBack={onBack}
      foot={far && !busy ? (
        <>
          <SideButton onClick={onNext}>Do it later</SideButton>
          <MainButton icon={Camera} onClick={retake}>Retake selfie</MainButton>
        </>
      ) : <MainButton working={busy ? 'Sending selfie…' : ''} missing={held ? 'Send the selfie first' : ''} onClick={onNext}>Continue to Consent</MainButton>}
    >
      {held ? <HeldNotice what="Selfie" busy={busy} onRetry={onRetryHeld} /> : null}
      {far ? (
        <Notice title={`You were ${distanceText(gps.distanceMeters)} from the clinic`}>
          <p>Move within {RADIUS_M} m, then take the selfie again. You can’t submit until you do.</p>
        </Notice>
      ) : null}
      <div className="six-step__camera"><img src={selfie.url} alt="Check-in selfie" decoding="async" /></div>
      <Card>
        <div className="six-step__split">
          <div>
            <strong>In Time {inTime ? formatTime(inTime) : '–'}</strong>
            {gps?.withinRadius === true ? <Done>Within {RADIUS_M} m of clinic</Done> : null}
          </div>
          {!far ? <LinkButton icon={RotateCcw} disabled={busy} onClick={retake}>Retake</LinkButton> : null}
        </div>
      </Card>
    </Shell>
  );
}

function ItemsStep({ patientCount, productCount, setProductCount, items, setItems, saveState, flush, onBack, onNext }) {
  const [leaving, setLeaving] = useState(false);
  const patch = (index, change) => setItems(items.map((row, i) => (i === index ? { ...row, ...change } : row)));
  const open = items.find((row) => !isFilled(row));
  const missing = (productCount === '' && 'Enter the product count') || (open && `Enter ${open.itemName}`) || '';
  const unit = (row) => (row.unit ? ` (${row.unit})` : '');

  async function leave(then) {
    setLeaving(true);
    const saved = await flush();
    setLeaving(false);
    if (saved) then();
  }
  return (
    <Shell
      step={5}
      onBack={() => leave(onBack)}
      foot={saveState === 'failed'
        ? <MainButton icon={RotateCcw} working={leaving ? 'Saving…' : ''} onClick={() => leave(onNext)}>Try again</MainButton>
        : <MainButton missing={missing} working={leaving ? 'Saving…' : ''} onClick={() => leave(onNext)}>Continue to End</MainButton>}
    >
      {saveState === 'failed' ? <Notice title="Not saved yet"><p>Keep this page open. Your entries are still here and save when the signal is back.</p></Notice> : null}
      <Card>
        <div className="six-step__pair">
          <div className="six-step__count">
            <span className="six-step__label">Patients screened</span>
            <strong>{patientCount}</strong>
            <p className="six-step__text">Counted for you</p>
          </div>
          <Stepper label="Product count" value={productCount} onChange={setProductCount} />
        </div>
      </Card>
      {items.length ? <h2 className="six-step__group">Consumables</h2> : null}
      {items.map((row, index) => (
        <Card key={row.productId} title={row.itemName}>
          <div className="six-step__pair">
            <Stepper label={`Used${unit(row)}`} name={`${row.itemName} used`} value={String(row.quantityUsed ?? '')} onChange={(quantityUsed) => patch(index, { quantityUsed })} />
            <Stepper label={`Wasted${unit(row)}`} name={`${row.itemName} wasted`} value={String(row.wastage ?? '')} onChange={(wastage) => patch(index, { wastage })} />
          </div>
        </Card>
      ))}
    </Shell>
  );
}

function UploadRow({ name, hint, doc, held, busy, viewUrl, onPick, onRemove }) {
  const inputRef = useRef(null);
  const url = viewUrl(doc);
  return (
    <li>
      <div><strong>{name}</strong><p className="six-step__text">{held ? 'Not sent yet' : hint}</p></div>
      {doc ? (
        <>
          <Done>Added</Done>
          {url ? <a className="six-step__icon" href={url} target="_blank" rel="noopener noreferrer" aria-label={`View ${name}`}><Eye size={20} aria-hidden="true" /></a> : null}
          <button type="button" className="six-step__icon is-danger" aria-label={`Remove ${name}`} disabled={busy} onClick={() => onRemove(doc)}><Trash2 size={20} aria-hidden="true" /></button>
        </>
      ) : (
        <>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onPick(file);
            }}
          />
          <button type="button" className="six-step__small" aria-label={`Add ${name}`} disabled={busy} onClick={() => inputRef.current?.click()}><Upload size={18} aria-hidden="true" />Add</button>
        </>
      )}
    </li>
  );
}

function Totals({ patients, products, items }) {
  return (
    <dl className="six-step__totals">
      {[[patients, 'Patients'], [products || 0, 'Products'], [items, 'Consumables']].filter(([n]) => n !== null).map(([n, label]) => <div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}
    </dl>
  );
}

const DOC_NAMES = { doctor_form: 'Doctor Form', patient_form: 'Patient Form', gps_selfie_out: 'Check-out selfie' };

function EndStep({ camp, context, consent, totals, selfies, held, inTime, busy, readLocation, viewUrl, onUpload, onRetryHeld, onDeleteDoc, onSubmit, onBack, goTo }) {
  const [camera, setCamera] = useState(false);
  const docOf = (type) => (context.documents || []).find((doc) => doc.docType === type) || null;
  const gps = context.form?.executorGps;
  if (camera && !selfies.out.url) {
    return (
      <SelfieCamera
        step={6}
        title="Check-out selfie"
        camp={camp}
        busy={busy}
        readLocation={readLocation}
        close
        onBack={() => setCamera(false)}
        onCapture={async (file) => { await onUpload('gps_selfie_out', file); setCamera(false); }}
      />
    );
  }
  const needsSelfie = !selfies.in.ready || gps?.withinRadius === false;
  const missing = (held && 'Send the photo first')
    || (!docOf('doctor_form') && 'Add the Doctor Form')
    || (!docOf('patient_form') && 'Add the Patient Form')
    || '';
  return (
    <Shell
      step={6}
      onBack={onBack}
      foot={needsSelfie
        ? <MainButton icon={Camera} onClick={() => goTo(2)}>Retake check-in selfie</MainButton>
        : <MainButton icon={Send} missing={missing} working={busy ? 'Please wait…' : ''} onClick={onSubmit}>Submit camp</MainButton>}
    >
      {held && DOC_NAMES[held.docType] ? <HeldNotice what={DOC_NAMES[held.docType]} busy={busy} onRetry={onRetryHeld} /> : null}
      <Card title="Add these to finish">
        <ul className="six-step__uploads">
          {['doctor_form', 'patient_form'].map((type) => (
            <UploadRow key={type} name={DOC_NAMES[type]} hint="Required" doc={docOf(type)} held={held?.docType === type} busy={busy} viewUrl={viewUrl} onPick={(file) => onUpload(type, file)} onRemove={onDeleteDoc} />
          ))}
          <li>
            <div><strong>Check-out selfie</strong><p className="six-step__text">Optional, for Out Time</p></div>
            {selfies.out.ready ? (
              <>
                <Done>Added</Done>
                <button type="button" className="six-step__icon is-danger" aria-label="Remove Check-out selfie" disabled={busy} onClick={() => onDeleteDoc(selfies.out.doc || { docType: 'gps_selfie_out', fileId: 'local:gps_selfie_out' })}><Trash2 size={20} aria-hidden="true" /></button>
              </>
            ) : (
              <button type="button" className="six-step__small" aria-label="Take check-out selfie" disabled={busy || Boolean(held)} onClick={() => setCamera(true)}><Camera size={18} aria-hidden="true" />Take</button>
            )}
          </li>
        </ul>
      </Card>
      <Card title="Check before you submit">
        <Totals {...totals} />
        <p className="six-step__text">Consent from {consent?.name}<br />In Time {inTime ? formatTime(inTime) : '–'}</p>
      </Card>
      <p className="six-step__text is-centre">You can’t make changes after submitting.</p>
    </Shell>
  );
}

function Submitted({ camp, totals, inTime, outTime, closed, checkReopened }) {
  return (
    <main className="camp-execute six-step six-step__finish">
      <span className="six-step__finish-tick"><Check size={44} aria-hidden="true" /></span>
      <h1>{closed ? 'Camp closed' : 'Camp submitted'}</h1>
      <div className="six-step__text"><LockedNote closed={closed} checkReopened={checkReopened} /></div>
      <Card title={camp.clinicName || camp.clinicLabel} action={<span className="six-step__text">{camp.campId}</span>}>
        <Totals {...totals} />
        <p className="six-step__text">In {inTime ? formatTime(inTime) : '–'}{outTime ? ` · Out ${formatTime(outTime)}` : ''}</p>
      </Card>
    </main>
  );
}

/** On Android the page shrinks above the keyboard, so the bottom button stays in view. */
function useKeyboardFriendlyViewport() {
  useEffect(() => {
    const meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return undefined;
    const before = meta.content;
    meta.content = `${before}, interactive-widget=resizes-content`;
    return () => { meta.content = before; };
  }, []);
}

export function SixStepForm({
  token, context, busy, error, setError, inTime, outTime, productCount, setProductCount, consumables: saved, setConsumables,
  selfies, held, viewUrl, readLocation, onUpload, onRetryHeld, onDeleteDoc, onSubmit, run, refreshConsents, checkReopened,
}) {
  const { camp, fieldConsent } = context;
  const locked = Boolean(context.invite?.locked);
  const consumables = locked ? saved : mappedRows(context.consumableOptions || [], saved);
  const [step, setStep] = useState(() => firstOpenStep({ selfieReady: selfies.in.ready, fieldConsent, productCount, items: consumables }));
  useKeyboardFriendlyViewport();
  useEffect(() => {
    setWaitLimit(true);
    return () => setWaitLimit(false);
  }, []);

  const body = useMemo(
    // A blank count is left out: the server would store it as 0.
    () => ({ ...(productCount === '' ? {} : { productCount: Number(productCount) }), consumablesUsed: consumables }),
    // Compared by content: the list is rebuilt on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [productCount, JSON.stringify(consumables)],
  );
  const save = useCallback((next) => campExecuteApi.saveDraft(token, next), [token]);
  const { saveState, flush } = useAutoSave(body, save, !locked);

  /** A patient's test report the network could not take yet: { id, serial, file }. */
  const [heldReport, setHeldReport] = useState(null);
  async function sendReport(patient, file) {
    if (!file || busy) return;
    const result = await run(async () => {
      const small = file.type.startsWith('image/') ? await compressImageFile(file, { maxBytes: SMALL_PHOTO_BYTES }) : file;
      return campExecuteApi.uploadPatientReport(token, patient.id, small);
    }, { quietOffline: true });
    setHeldReport(!result.ok && result.noNetwork ? { id: patient.id, serial: patient.serial, file } : null);
  }

  // A photo that is still on the phone goes by itself when the connection returns.
  const retryRef = useRef(null);
  useEffect(() => { retryRef.current = held ? onRetryHeld : heldReport ? () => sendReport(heldReport, heldReport.file) : null; });
  const unsent = Boolean(held || heldReport);
  useEffect(() => {
    if (!unsent) return undefined;
    const warn = (event) => event.preventDefault();
    const retry = () => retryRef.current?.();
    window.addEventListener('online', retry);
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('online', retry);
      window.removeEventListener('beforeunload', warn);
    };
  }, [unsent]);

  const goTo = (next) => { setError(''); setStep(next); };
  /** On a slow network a reply can come after the person has moved on: then leave them where they are. */
  const move = (by) => {
    setError('');
    setStep((now) => (now === step ? step + by : now));
  };
  const reopenReason = context.invite?.reopenReason || '';
  const status = useMemo(() => ({ saveState: unsent ? 'failed' : saveState, busy, error, reopenReason }), [unsent, saveState, busy, error, reopenReason]);
  const patientCount = fieldConsent.patients.filter((patient) => patient.complete).length;
  const totals = { patients: patientCount, products: productCount, items: consumables.length ? consumables.filter((row) => Number(row.quantityUsed) > 0).length : null };
  const nav = { onBack: () => move(-1), onNext: () => move(1) };
  const consentProps = { token, camp, fieldConsent, busy, run, refresh: refreshConsents, ...nav };

  if (locked) return <Submitted camp={camp} totals={totals} inTime={inTime} outTime={outTime} closed={context.invite.closed} checkReopened={checkReopened} />;
  return (
    <FormStatus.Provider value={status}>
      {step === 1 ? <ReachStep camp={camp} {...nav} /> : null}
      {step === 2 ? (
        <SelfieStep camp={camp} selfie={selfies.in} held={held?.docType === 'gps_selfie' ? held : null} gps={context.form?.executorGps} {...{ inTime, busy, readLocation, onUpload, onRetryHeld, onDeleteDoc }} {...nav} />
      ) : null}
      {step === 3 ? <ConsentStep {...consentProps} /> : null}
      {step === 4 ? <PatientsStep {...consentProps} viewUrl={viewUrl} sendReport={sendReport} heldReport={heldReport} dropHeldReport={() => setHeldReport(null)} /> : null}
      {step === 5 ? (
        <ItemsStep patientCount={patientCount} items={consumables} setItems={setConsumables} {...{ productCount, setProductCount, saveState, flush }} {...nav} />
      ) : null}
      {step === 6 ? (
        <EndStep consent={fieldConsent.campConsent} {...{ camp, context, totals, selfies, held, inTime, busy, readLocation, viewUrl, onUpload, onRetryHeld, onDeleteDoc, onSubmit, goTo }} onBack={nav.onBack} />
      ) : null}
    </FormStatus.Provider>
  );
}
