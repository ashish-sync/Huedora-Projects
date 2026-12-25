import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../../shared/api.js';
import { useGeoLookup } from '../../shared/GeoLookupContext.jsx';
import { resolveZoneForState } from '../../constants/geoZones.js';

const empty = {
  pinCode: '',
  state: '',
  zone: '',
  district: '',
  stateId: '',
  districtId: '',
};

function enrichWithZone(loc) {
  const zone = loc.zone || (loc.state ? resolveZoneForState(loc.state) : '');
  return { ...loc, zone };
}

/**
 * PIN-first location control: enter 6-digit PIN → state, zone, and district auto-fill from master.
 */
export default function PinLocationLookup({
  value = empty,
  onChange,
  required = false,
  disabled = false,
  labels = {},
  pinOnly = false,
}) {
  const v = { ...empty, ...value };
  const geoLookup = useGeoLookup();
  const fieldId = useId();
  const [lookupState, setLookupState] = useState('idle');
  const [lookupError, setLookupError] = useState('');
  const lastLookupPin = useRef('');

  const emit = (patch) => {
    onChange?.(enrichWithZone({ ...v, ...patch }));
  };

  useEffect(() => {
    const pin = String(v.pinCode || '').replace(/\D+/g, '');
    if (pin.length !== 6) {
      setLookupState('idle');
      setLookupError('');
      if (pin.length < 6) {
        lastLookupPin.current = '';
      }
      return undefined;
    }

    // Already resolved for this PIN (e.g. remount after stage switch) — don't re-emit.
    if (lastLookupPin.current === pin && v.state && v.district) {
      return undefined;
    }
    if (!lastLookupPin.current && v.state && v.district && (v.stateId || v.districtId)) {
      lastLookupPin.current = pin;
      setLookupState('found');
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setLookupState('loading');
      setLookupError('');
      (geoLookup?.lookupPin
        ? geoLookup.lookupPin(pin)
        : api(`/geo/pin-codes/lookup/${pin}`))
        .then((r) => {
          if (cancelled) return;
          const resolved = r.resolved || (Array.isArray(r.data) && r.data.length ? r.data[0] : null);
          lastLookupPin.current = pin;
          if (!resolved) {
            setLookupState('not-found');
            emit({
              state: '',
              zone: '',
              district: '',
              stateId: '',
              districtId: '',
            });
            return;
          }
          setLookupState('found');
          const next = {
            pinCode: pin,
            state: resolved.stateName || '',
            district: resolved.districtName || '',
            zone: resolved.zone || resolveZoneForState(resolved.stateName),
            stateId: resolved.stateId || '',
            districtId: resolved.districtId || '',
          };
          const samePlace = String(next.stateId || '') === String(v.stateId || '')
            && String(next.districtId || '') === String(v.districtId || '')
            && String(next.state || '').toLowerCase() === String(v.state || '').toLowerCase()
            && String(next.district || '').toLowerCase() === String(v.district || '').toLowerCase();
          if (samePlace && v.state && v.district) {
            // IDs may still be missing on the parent — emit only when hydration helps.
            if ((!v.stateId && next.stateId) || (!v.districtId && next.districtId)) {
              emit(next);
            }
            return;
          }
          emit(next);
        })
        .catch((e) => {
          if (cancelled) return;
          setLookupState('error');
          setLookupError(e.message);
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lookup on PIN change only
  }, [v.pinCode]);

  const onPinChange = (raw) => {
    const pinCode = String(raw).replace(/\D+/g, '').slice(0, 6);
    lastLookupPin.current = '';
    if (pinCode.length < 6) {
      emit({
        pinCode,
        state: '',
        zone: '',
        district: '',
        stateId: '',
        districtId: '',
      });
    } else {
      emit({ pinCode });
    }
  };

  if (pinOnly) {
    return (
      <label className="field pin-location-lookup-field">
        {labels.pinCode || 'PIN Code'}
        {required ? ' *' : ''}
        <input
          required={required}
          disabled={disabled}
          inputMode="numeric"
          maxLength={6}
          placeholder="6-digit PIN"
          value={v.pinCode}
          onChange={(e) => onPinChange(e.target.value)}
        />
        {lookupState === 'loading' ? (
          <p className="muted" style={{ margin: 'var(--space-1) 0 0', fontSize: 'var(--text-body-size)' }}>
            Looking up PIN…
          </p>
        ) : null}
        {lookupState === 'not-found' ? (
          <p className="error-text" style={{ margin: 'var(--space-1) 0 0', fontSize: 'var(--text-body-size)' }}>
            PIN not found in master. Ask an admin to add this PIN in PIN Geography.
          </p>
        ) : null}
        {lookupError ? (
          <p className="error-text" style={{ margin: 'var(--space-1) 0 0', fontSize: 'var(--text-body-size)' }}>
            {lookupError}
          </p>
        ) : null}
      </label>
    );
  }

  return (
    <div className="pin-location-lookup location-cascade">
      <div className="field">
        <label htmlFor={`${fieldId}-pin`}>
          {labels.pinCode || 'PIN Code'}
          {required ? ' *' : ''}
        </label>
        <input
          id={`${fieldId}-pin`}
          required={required}
          disabled={disabled}
          inputMode="numeric"
          maxLength={6}
          placeholder="6-digit PIN"
          value={v.pinCode}
          onChange={(e) => onPinChange(e.target.value)}
        />
        {lookupState === 'loading' ? (
          <p className="muted" style={{ margin: 'var(--space-1) 0 0', fontSize: 'var(--text-body-size)' }}>
            Looking up PIN…
          </p>
        ) : null}
        {lookupState === 'not-found' ? (
          <p className="error-text" style={{ margin: 'var(--space-1) 0 0', fontSize: 'var(--text-body-size)' }}>
            PIN not found in master. Ask an admin to add this PIN in PIN Geography.
          </p>
        ) : null}
        {lookupError ? (
          <p className="error-text" style={{ margin: 'var(--space-1) 0 0', fontSize: 'var(--text-body-size)' }}>
            {lookupError}
          </p>
        ) : null}
      </div>

      <div className="field">
        <label htmlFor={`${fieldId}-state`}>{labels.state || 'State'}</label>
        <input id={`${fieldId}-state`} readOnly className="input-readonly" value={v.state || ''} placeholder="Auto-filled from PIN" />
      </div>
      <div className="field">
        <label htmlFor={`${fieldId}-zone`}>{labels.zone || 'Zone'}</label>
        <input id={`${fieldId}-zone`} readOnly className="input-readonly" value={v.zone || ''} placeholder="Auto-filled from PIN" />
      </div>
      <div className="field">
        <label htmlFor={`${fieldId}-district`}>{labels.district || 'District'}</label>
        <input id={`${fieldId}-district`} readOnly className="input-readonly" value={v.district || ''} placeholder="Auto-filled from PIN" />
      </div>
    </div>
  );
}
