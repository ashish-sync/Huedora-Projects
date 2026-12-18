import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import { resolveZoneForState } from '../../constants/geoZones.js';
import { formatContactPersonName, formatDoctorName, formatDoctorNameLive } from '../../shared/textFormat.js';
import {
  CONTACT_PERSON_LEVEL_OPTIONS,
  DEFAULT_CONTACT_PERSON_LEVEL,
  emptyContactPerson,
} from '../camps/utils/campContactPersons.js';
import { DOCTOR_SPECIALTY_OPTIONS } from '../camps/constants/doctorSpecialty.js';
import {
  formatAdvanceBookingWorkingHours,
  getAdvanceBookingEligibility,
  minCampDateIsoSatisfyingAdvanceBooking,
  resolveBookingNoticeHours,
} from '../camps/utils/campAdvanceBooking.js';
import { clientOneApi } from './clientOneApi.js';
import { formatDate, formatTime } from '../../shared/dateFormat.js';

const POLL_MIN_MS = 3000;
const POLL_MAX_MS = 8000;

function ymd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function monthBounds(anchor) {
  const from = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const to = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  return { from: ymd(from), to: ymd(to), anchor };
}

function formatCompactDate(ymdStr) {
  const raw = String(ymdStr || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return '—';
  return formatDate(raw) || '—';
}

function timeOptions() {
  const out = [];
  for (let m = 7 * 60; m <= 22 * 60; m += 30) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    out.push(`${hh}:${mm}`);
  }
  return out;
}

const TIMES = timeOptions();
const TODAY = ymd(new Date());

function toneClass(tone) {
  if (tone === 'open') return 'c1-book-day--open';
  if (tone === 'partial') return 'c1-book-day--partial';
  if (tone === 'full') return 'c1-book-day--full';
  return 'c1-book-day--none';
}

function dayMetaLabel(cell) {
  if (!cell || !cell.total) return '';
  if (cell.tone === 'full') return 'Full';
  return `${cell.available} left`;
}

function blankRequestForm() {
  return {
    doctorName: '',
    doctorCode: '',
    speciality: DOCTOR_SPECIALTY_OPTIONS[0] || 'General Practitioner',
    campAddress: '',
    pincode: '',
    state: '',
    stateId: '',
    district: '',
    districtId: '',
    zone: '',
    city: '',
    cityId: '',
    contactPersons: [emptyContactPerson()],
    hq: '',
    hqManuallyEdited: false,
    expectedPatients: '',
    remarks: '',
  };
}

/** Prefill clinic/place/contact from a past camp; never copies schedule or identity. */
export function formFromRebookSeed(seed = {}) {
  const contact = Array.isArray(seed.contactPersons) && seed.contactPersons[0]
    ? seed.contactPersons[0]
    : emptyContactPerson();
  const pin = String(seed.pincode || '').replace(/\D+/g, '').slice(0, 6);
  const expected = seed.expectedPatients;
  return {
    doctorName: seed.doctorName || '',
    doctorCode: seed.doctorCode || '',
    speciality: seed.speciality || DOCTOR_SPECIALTY_OPTIONS[0] || 'General Practitioner',
    campAddress: seed.campAddress || '',
    pincode: pin,
    state: seed.state || '',
    stateId: seed.stateId || '',
    district: seed.district || '',
    districtId: seed.districtId || '',
    zone: seed.zone || resolveZoneForState(seed.state || '') || '',
    city: seed.city || '',
    cityId: seed.cityId || '',
    contactPersons: [{
      level: seed.contactPersonLevel || contact.level || DEFAULT_CONTACT_PERSON_LEVEL,
      name: contact.name || seed.fieldPersonName || '',
      phone: contact.phone || seed.fieldPersonPhone || '',
    }],
    hq: seed.hq || '',
    hqManuallyEdited: Boolean(String(seed.hq || '').trim()),
    expectedPatients: expected == null || expected === '' ? '' : String(expected),
    remarks: seed.remarks || '',
  };
}

/**
 * Client One device booking — day counts, soft lock, confirm → Camp One.
 */
export default function ClientOneDeviceBooking({
  canBookCamps = true,
  rebookSeed = null,
  onRebookConsumed,
}) {
  const [month, setMonth] = useState(() => monthBounds(new Date()));
  const [requirements, setRequirements] = useState([]);
  const [days, setDays] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('13:00');
  const [form, setForm] = useState(blankRequestForm);
  const [cities, setCities] = useState([]);
  const [loadingCities, setLoadingCities] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState('');
  const [hold, setHold] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [rebookFromCampId, setRebookFromCampId] = useState('');
  const pollRef = useRef(null);
  const lastPinRef = useRef('');
  const appliedRebookKeyRef = useRef('');
  const primaryTypeId = requirements[0]?.deviceMasterId || '';
  // Programme Booking Notice — same lead-time rule as the Request Form.
  const [bookingNotice, setBookingNotice] = useState(null);
  const bookingNoticeHours = resolveBookingNoticeHours(
    bookingNotice?.bookingNoticeHours ?? bookingNotice?.bookingNotice,
  );
  const bookingNoticeLabel = formatAdvanceBookingWorkingHours(bookingNoticeHours * 60 * 60 * 1000);
  const minBookDate = useMemo(
    () => minCampDateIsoSatisfyingAdvanceBooking(new Date(), startTime || '10:00', bookingNoticeHours),
    [startTime, bookingNoticeHours],
  );
  const noticeEligibility = useMemo(
    () => getAdvanceBookingEligibility(
      { campDate: selectedDate, startTime },
      new Date(),
      { requiredHours: bookingNoticeHours },
    ),
    [selectedDate, startTime, bookingNoticeHours],
  );
  const noticeError = noticeEligibility.ready && !noticeEligibility.ok ? noticeEligibility.message : '';

  useEffect(() => {
    let cancelled = false;
    clientOneApi.deviceBookingNotice()
      .then((data) => { if (!cancelled) setBookingNotice(data || {}); })
      .catch(() => { if (!cancelled) setBookingNotice({}); });
    return () => { cancelled = true; };
  }, []);

  const dayMap = useMemo(() => {
    const map = new Map();
    for (const cell of days || []) map.set(cell.date, cell);
    return map;
  }, [days]);

  const hasAnyAvailability = useMemo(
    () => (days || []).some((cell) => Number(cell?.total) > 0),
    [days],
  );

  const primaryContact = form.contactPersons[0] || emptyContactPerson();

  const formReady = useMemo(() => {
    const phoneOk = /^\d{10}$/.test(String(primaryContact.phone || ''));
    const pinOk = /^\d{6}$/.test(String(form.pincode || ''));
    const patientsOk = String(form.expectedPatients || '').trim() !== '';
    return Boolean(
      selectedDate
      && startTime
      && endTime
      && String(form.doctorName || '').trim()
      && String(form.doctorCode || '').trim()
      && String(form.speciality || '').trim()
      && String(form.campAddress || '').trim()
      && pinOk
      && String(form.city || '').trim()
      && String(primaryContact.level || '').trim()
      && String(primaryContact.name || '').trim()
      && phoneOk
      && String(form.hq || '').trim()
      && patientsOk
      && String(form.remarks || '').trim(),
    );
  }, [selectedDate, startTime, endTime, form, primaryContact]);

  const patchForm = useCallback((patch) => {
    setForm((prev) => ({ ...prev, ...patch }));
  }, []);

  const loadRequirements = useCallback(async () => {
    const rows = await clientOneApi.deviceBookingRequirements();
    setRequirements(Array.isArray(rows) ? rows : []);
  }, []);

  const loadCalendar = useCallback(async () => {
    if (!requirements.length) {
      setDays([]);
      return;
    }
    const calendars = await Promise.all(requirements.map((row) => (
      clientOneApi.deviceBookingCalendar({
        deviceMasterId: row.deviceMasterId,
        fromDate: month.from,
        toDate: month.to,
        campCityId: form.cityId || undefined,
        campDistrictId: form.districtId || undefined,
      })
    )));
    const byDate = new Map();
    requirements.forEach((row, index) => {
      const qty = Math.max(1, Number(row.qty) || 1);
      for (const cell of calendars[index]?.days || []) {
        const current = byDate.get(cell.date) || {
          date: cell.date,
          total: 0,
          available: Number.POSITIVE_INFINITY,
          booked: 0,
          short: false,
        };
        const available = Number(cell.available) || 0;
        current.total += Number(cell.total) || 0;
        current.booked += Number(cell.booked) || 0;
        current.available = Math.min(current.available, available);
        if (available < qty || !cell.total) current.short = true;
        byDate.set(cell.date, current);
      }
    });
    setDays([...byDate.values()].map((cell) => ({
      date: cell.date,
      total: cell.total,
      available: Number.isFinite(cell.available) ? cell.available : 0,
      booked: cell.booked,
      tone: cell.short || !cell.total ? (cell.total ? 'full' : 'none') : (cell.booked ? 'partial' : 'open'),
    })));
  }, [requirements, month.from, month.to, form.cityId, form.districtId]);

  useEffect(() => {
    let cancelled = false;
    setError('');
    loadRequirements().catch((err) => {
      if (!cancelled) setError(err.message || 'Failed to load device requirements');
    });
    return () => {
      cancelled = true;
    };
  }, [loadRequirements]);

  useEffect(() => {
    if (!rebookSeed || (!rebookSeed._id && !rebookSeed.campId)) return;
    const key = String(rebookSeed._id || rebookSeed.campId);
    if (appliedRebookKeyRef.current === key) return;
    appliedRebookKeyRef.current = key;
    const nextForm = formFromRebookSeed(rebookSeed);
    setForm(nextForm);
    setSelectedDate('');
    setStartTime('09:00');
    setEndTime('13:00');
    setHold(null);
    setError('');
    setMsg('');
    setRebookFromCampId(rebookSeed.campId || key);
    const pin = String(nextForm.pincode || '');
    lastPinRef.current = pin.length === 6 ? pin : '';
    onRebookConsumed?.();
  }, [rebookSeed, onRebookConsumed]);

  useEffect(() => {
    if (!form.stateId) {
      setCities([]);
      return undefined;
    }
    let cancelled = false;
    setLoadingCities(true);
    clientOneApi.geoCities({ stateIds: [form.stateId] })
      .then((rows) => {
        if (!cancelled) setCities(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (!cancelled) setCities([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingCities(false);
      });
    return () => {
      cancelled = true;
    };
  }, [form.stateId]);

  useEffect(() => {
    const pin = String(form.pincode || '').replace(/\D+/g, '');
    if (pin.length !== 6) {
      lastPinRef.current = '';
      setPinError('');
      return undefined;
    }
    if (lastPinRef.current === pin) return undefined;
    let cancelled = false;
    setPinBusy(true);
    setPinError('');
    clientOneApi.geoPinLookup(pin)
      .then((payload) => {
        if (cancelled) return;
        lastPinRef.current = pin;
        const resolved = payload?.resolved || payload?.data?.[0] || null;
        if (!resolved) {
          setPinError('PIN not found in master');
          return;
        }
        const nextState = resolved.stateName || '';
        const nextStateId = resolved.stateId || '';
        const nextDistrict = resolved.districtName || '';
        const nextDistrictId = resolved.districtId || '';
        const nextZone = resolved.zone || resolveZoneForState(nextState);
        setForm((prev) => {
          const samePlace = String(prev.stateId || '') === String(nextStateId)
            && String(prev.districtId || '') === String(nextDistrictId);
          return {
            ...prev,
            pincode: pin,
            state: nextState,
            stateId: nextStateId,
            district: nextDistrict,
            districtId: nextDistrictId,
            zone: nextZone,
            city: samePlace ? prev.city : '',
            cityId: samePlace ? prev.cityId : '',
            hq: prev.hqManuallyEdited ? prev.hq : (samePlace ? prev.hq : (prev.city || '')),
          };
        });
      })
      .catch((err) => {
        if (!cancelled) {
          lastPinRef.current = '';
          setPinError(err?.message || 'PIN lookup failed');
        }
      })
      .finally(() => {
        if (!cancelled) setPinBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [form.pincode]);

  useEffect(() => {
    let cancelled = false;
    if (!primaryTypeId) return undefined;
    loadCalendar().catch((err) => {
      if (!cancelled) setError(err.message || 'Failed to load availability');
    });
    return () => {
      cancelled = true;
    };
  }, [loadCalendar, primaryTypeId]);

  useEffect(() => {
    if (!primaryTypeId) return undefined;
    let cancelled = false;
    const schedule = () => {
      const wait = POLL_MIN_MS + Math.floor(Math.random() * (POLL_MAX_MS - POLL_MIN_MS));
      pollRef.current = setTimeout(async () => {
        if (cancelled) return;
        try {
          await loadCalendar();
        } catch {
          /* keep last good calendar */
        }
        if (!cancelled) schedule();
      }, wait);
    };
    schedule();
    return () => {
      cancelled = true;
      if (pollRef.current) clearTimeout(pollRef.current);
    };
  }, [loadCalendar, primaryTypeId]);

  const shiftMonth = (delta) => {
    const next = new Date(month.anchor.getFullYear(), month.anchor.getMonth() + delta, 1);
    setMonth(monthBounds(next));
  };

  const calendarCells = useMemo(() => {
    const first = new Date(month.anchor.getFullYear(), month.anchor.getMonth(), 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(month.anchor.getFullYear(), month.anchor.getMonth() + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startPad; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const date = ymd(new Date(month.anchor.getFullYear(), month.anchor.getMonth(), d));
      cells.push(date);
    }
    return cells;
  }, [month.anchor]);

  const onCityChange = (nextId) => {
    const match = cities.find((row) => String(row.id || row._id) === String(nextId));
    const cityName = match?.name || '';
    setForm((prev) => ({
      ...prev,
      cityId: nextId,
      city: cityName,
      hq: prev.hqManuallyEdited ? prev.hq : cityName,
    }));
  };

  const updateContact = (patch) => {
    setForm((prev) => {
      const current = prev.contactPersons[0] || emptyContactPerson();
      return {
        ...prev,
        contactPersons: [{ ...current, ...patch }],
      };
    });
  };

  const campPayload = () => ({
    campDate: selectedDate,
    startTime,
    endTime,
    cityId: form.cityId || undefined,
    city: form.city || undefined,
    state: form.state || undefined,
    stateId: form.stateId || undefined,
    district: form.district || undefined,
    districtId: form.districtId || undefined,
    zone: form.zone || undefined,
    pincode: form.pincode || undefined,
    campAddress: form.campAddress || undefined,
    addressManualEntry: true,
    doctorName: formatDoctorName(form.doctorName) || undefined,
    doctorCode: form.doctorCode || undefined,
    speciality: form.speciality || undefined,
    contactPersonLevel: primaryContact.level || undefined,
    fieldPersonName: formatContactPersonName(primaryContact.name) || undefined,
    fieldPersonPhone: primaryContact.phone || undefined,
    contactPersons: [{
      level: primaryContact.level || DEFAULT_CONTACT_PERSON_LEVEL,
      name: formatContactPersonName(primaryContact.name),
      phone: primaryContact.phone || '',
    }],
    hq: form.hq || undefined,
    expectedPatients: form.expectedPatients === '' ? undefined : Number(form.expectedPatients),
    remarks: form.remarks || undefined,
  });

  const createHold = async () => {
    if (!selectedDate) {
      setError('Select a date on the calendar.');
      return;
    }
    if (!formReady) {
      setError('Fill all camp request details before reserving devices.');
      return;
    }
    if (noticeError) {
      setError(noticeError);
      return;
    }
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const data = await clientOneApi.deviceBookingCreateHold({
        campDate: selectedDate,
        startTime,
        endTime,
        campCityId: form.cityId || undefined,
        campDistrictId: form.districtId || undefined,
        requirements: requirements.map((row) => ({
          deviceMasterId: row.deviceMasterId,
          quantity: row.qty,
        })),
      });
      setHold(data);
      setMsg(`Devices reserved until ${formatTime(data.softLockExpiresAt)}. Confirm to create the camp.`);
      await loadCalendar();
    } catch (err) {
      setError(err.message || 'Could not reserve devices');
    } finally {
      setBusy(false);
    }
  };

  const releaseHold = async () => {
    if (!hold?.softLockToken) return;
    setBusy(true);
    setError('');
    try {
      await clientOneApi.deviceBookingReleaseHold(hold.softLockToken);
      setHold(null);
      setMsg('Reservation released.');
      await loadCalendar();
    } catch (err) {
      setError(err.message || 'Could not release reservation');
    } finally {
      setBusy(false);
    }
  };

  const confirmHold = async () => {
    if (!hold?.softLockToken) return;
    if (!formReady) {
      setError('Fill all camp request details before confirming.');
      return;
    }
    if (noticeError) {
      setError(noticeError);
      return;
    }
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const data = await clientOneApi.deviceBookingConfirmHold(hold.softLockToken, campPayload());
      setHold(null);
      setMsg(`Camp ${data.camp?.campId || ''} created — pending confirmation.`);
      setForm(blankRequestForm());
      setSelectedDate('');
      setRebookFromCampId('');
      appliedRebookKeyRef.current = '';
      lastPinRef.current = '';
      await loadCalendar();
    } catch (err) {
      setError(err.message || 'Could not confirm booking');
    } finally {
      setBusy(false);
    }
  };

  if (!canBookCamps) {
    return (
      <section className="c1-book" aria-label="Booking">
        <div className="client-one-card c1-book__empty">
          <p className="c1-book__empty-title">Booking not available</p>
          <p className="meta-text">
            Your login level cannot book camps for this programme. Ask Tylo ops to enable your level under Client One access → Who can book camps.
          </p>
        </div>
      </section>
    );
  }

  const formLocked = busy || Boolean(hold);

  return (
    <section className="c1-book" aria-label="Booking">
      {rebookFromCampId ? (
        <p className="c1-book__banner c1-book__banner--rebook" role="status">
          Rebooking from {rebookFromCampId} — pick a new date and time. Clinic and place details are prefilled; a new camp will be created.
        </p>
      ) : null}
      {error ? <p className="error-text c1-book__banner c1-book__banner--error" role="alert">{error}</p> : null}
      {msg ? <p className="ok-text c1-book__banner c1-book__banner--ok">{msg}</p> : null}

      <div className="c1-book__layout">
        <div className="client-one-card c1-book__calendar">
          <div className="c1-book-cal-toolbar">
            <div className="c1-book-cal-head">
              <button
                type="button"
                className="c1-book-cal-nav"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
              >
                <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <strong className="c1-book-cal-head__label">
                {month.anchor.toLocaleString(undefined, { month: 'long', year: 'numeric' })}
              </strong>
              <button
                type="button"
                className="c1-book-cal-nav"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
              >
                <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="c1-book-legend" aria-hidden="true">
              <span className="c1-book-legend__item c1-book-legend__item--open">Open</span>
              <span className="c1-book-legend__item c1-book-legend__item--partial">Partial</span>
              <span className="c1-book-legend__item c1-book-legend__item--full">Full</span>
            </div>
          </div>

          {!primaryTypeId ? (
            <p className="meta-text c1-book__hint">Add programme device requirements to see availability.</p>
          ) : null}
          <p className="meta-text c1-book__hint">
            Booking Notice: minimum {bookingNoticeLabel} (Mon–Sat, 10 AM–7 PM IST; Sundays excluded).
          </p>
          {primaryTypeId && !hasAnyAvailability ? (
            <p className="meta-text c1-book__hint">
              No bookable serials for this month
              {form.cityId ? ' in the selected city' : ''}
              . Try another city or month.
            </p>
          ) : null}

          <div className="c1-book-cal-grid" role="grid" aria-label="Availability calendar">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label) => (
              <div key={label} className="c1-book-cal-dow" aria-label={label}>
                <span className="c1-book-cal-dow__full">{label}</span>
                <span className="c1-book-cal-dow__short" aria-hidden="true">{label.charAt(0)}</span>
              </div>
            ))}
            {calendarCells.map((date, idx) => {
              if (!date) return <div key={`pad-${idx}`} className="c1-book-day c1-book-day--pad" />;
              const cell = dayMap.get(date);
              const selected = selectedDate === date;
              const past = date < TODAY;
              const tooSoon = !past && date < minBookDate;
              const noStock = !cell?.total;
              const blocked = past || tooSoon || noStock || cell?.tone === 'full';
              const meta = dayMetaLabel(cell);
              const metaShort = cell?.tone === 'full'
                ? 'Full'
                : (cell?.total ? String(cell.available) : '');
              return (
                <button
                  key={date}
                  type="button"
                  className={`c1-book-day ${toneClass(cell?.tone)} ${selected ? 'is-selected' : ''}${past || tooSoon ? ' is-past' : ''}`}
                  onClick={() => setSelectedDate(date)}
                  disabled={busy || blocked}
                  title={tooSoon
                    ? `Needs ${bookingNoticeLabel} notice`
                    : (cell?.total
                      ? `${cell.available} available · ${cell.booked} booked`
                      : 'No devices')}
                >
                  <span className="c1-book-day__num">{Number(date.slice(8, 10))}</span>
                  {meta ? (
                    <span className="c1-book-day__meta">
                      <span className="c1-book-day__meta-full">{meta}</span>
                      <span className="c1-book-day__meta-short" aria-hidden="true">{metaShort}</span>
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="client-one-card c1-book__panel">
          <h3 className="c1-book__section-title">Book camp</h3>

          <div className="c1-book-form">
            <p className="c1-book-group__title">Clinic</p>
            <Input
              label="Doctor Name"
              value={form.doctorName}
              onChange={(e) => patchForm({ doctorName: formatDoctorNameLive(e.target.value) })}
              onBlur={(e) => patchForm({ doctorName: formatDoctorName(e.target.value) })}
              placeholder="e.g. Rajesh Kumar"
              required
              disabled={formLocked}
            />
            <Input
              label="Legacy Code"
              value={form.doctorCode}
              onChange={(e) => patchForm({ doctorCode: e.target.value })}
              required
              disabled={formLocked}
            />

            <div className="field">
              <span className="field__label">Specialty</span>
              <select
                className="tylo-select"
                value={form.speciality}
                onChange={(e) => patchForm({ speciality: e.target.value })}
                disabled={formLocked}
                required
              >
                {DOCTOR_SPECIALTY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <span className="field__label">Camp Date</span>
              <div className={`c1-book-date-chip${selectedDate ? ' has-value' : ''}`}>
                {selectedDate ? formatCompactDate(selectedDate) : 'Pick a day on the calendar'}
              </div>
              {noticeError ? <p className="error-text">{noticeError}</p> : null}
            </div>

            <label className="field">
              <span className="field__label">Start Time</span>
              <select
                className="tylo-select"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                disabled={formLocked}
              >
                {TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>

            <label className="field">
              <span className="field__label">End Time</span>
              <select
                className="tylo-select"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                disabled={formLocked}
              >
                {TIMES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>

            <p className="c1-book-group__title">Place</p>
            <label className="field c1-book-form__full">
              <span className="field__label">Camp / Clinic Address</span>
              <textarea
                className="c1-book-textarea"
                rows={2}
                value={form.campAddress}
                onChange={(e) => patchForm({ campAddress: e.target.value })}
                placeholder="Full clinic / camp address"
                disabled={formLocked}
                required
              />
            </label>

            <Input
              label="PIN Code"
              value={form.pincode}
              onChange={(e) => patchForm({
                pincode: e.target.value.replace(/\D+/g, '').slice(0, 6),
              })}
              inputMode="numeric"
              maxLength={6}
              placeholder="6-digit PIN"
              required
              disabled={formLocked}
              hint={pinBusy ? 'Looking up PIN…' : (pinError || (form.state ? `${form.district || '—'}, ${form.state}` : ''))}
            />

            <div className="field">
              <span className="field__label">City</span>
              <AdaptiveSelect
                className="c1-book-geo-select"
                name="booking-city"
                placeholder={
                  !form.stateId
                    ? 'Enter PIN first'
                    : loadingCities
                      ? 'Loading cities…'
                      : cities.length
                        ? 'Select city'
                        : 'No cities found'
                }
                value={form.cityId}
                onChange={(e) => onCityChange(e.target.value)}
                disabled={formLocked || !form.stateId}
                aria-label="City"
              >
                {cities.map((ct) => {
                  const id = ct.id || ct._id;
                  return (
                    <option key={id} value={id}>
                      {ct.name}
                    </option>
                  );
                })}
              </AdaptiveSelect>
            </div>

            <p className="c1-book-group__title">Contact</p>
            <div className="field">
              <span className="field__label">Contact Person Level</span>
              <select
                className="tylo-select"
                value={primaryContact.level || ''}
                onChange={(e) => updateContact({ level: e.target.value })}
                disabled={formLocked}
                required
              >
                <option value="">Select…</option>
                {CONTACT_PERSON_LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <Input
              label="Contact Person Name"
              value={primaryContact.name || ''}
              onChange={(e) => updateContact({ name: e.target.value })}
              onBlur={(e) => updateContact({ name: formatContactPersonName(e.target.value) })}
              required
              disabled={formLocked}
            />

            <Input
              label="Contact Person Number"
              value={primaryContact.phone || ''}
              onChange={(e) => updateContact({
                phone: e.target.value.replace(/\D+/g, '').slice(0, 10),
              })}
              inputMode="numeric"
              maxLength={10}
              placeholder="10-digit mobile"
              required
              disabled={formLocked}
            />

            <Input
              label="HQ (Headquarter)"
              value={form.hq}
              onChange={(e) => patchForm({ hq: e.target.value, hqManuallyEdited: true })}
              required
              disabled={formLocked}
            />

            <Input
              label="Expected Patients"
              value={form.expectedPatients}
              onChange={(e) => patchForm({
                expectedPatients: e.target.value.replace(/\D+/g, ''),
              })}
              inputMode="numeric"
              required
              disabled={formLocked}
            />

            <Input
              label="Remarks"
              value={form.remarks}
              onChange={(e) => patchForm({ remarks: e.target.value })}
              required
              disabled={formLocked}
            />
          </div>

          {hold ? (
            <div className="c1-book-hold" role="status">
              <p className="c1-book-hold__title">Devices reserved</p>
              <p className="meta-text">
                {formatCompactDate(hold.campDate || selectedDate)}
                {' · '}
                {hold.startTime || startTime}
                –
                {hold.endTime || endTime}
                {form.city || form.state
                  ? ` · ${[form.city, form.state].filter(Boolean).join(', ')}`
                  : ''}
              </p>
              <p className="meta-text">
                Expires
                {' '}
                {formatTime(hold.softLockExpiresAt)}
              </p>
            </div>
          ) : null}

          <div className="c1-book-actions">
            {!hold ? (
              <Button
                type="button"
                variant="primary"
                loading={busy}
                disabled={!selectedDate || !requirements.length || !hasAnyAvailability || !formReady || Boolean(noticeError)}
                onClick={createHold}
              >
                Reserve devices
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="primary"
                  loading={busy}
                  disabled={!formReady}
                  onClick={confirmHold}
                >
                  Confirm booking
                </Button>
                <Button type="button" variant="secondary" disabled={busy} onClick={releaseHold}>
                  Cancel reservation
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
