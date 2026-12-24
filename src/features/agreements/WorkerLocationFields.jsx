import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../shared/api.js';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';

const keyOf = (city, state) => `${city}|${state}`;

/**
 * PIN Code and City of one person. A PIN from the PIN master fills City and State;
 * choosing a City fills State, so State is never typed.
 */
export default function WorkerLocationFields({ value, onChange, disabled = false, providerCity = '' }) {
  const [cities, setCities] = useState([]);
  const [note, setNote] = useState('');
  const latestPin = useRef('');

  useEffect(() => {
    api('/geo/cities?allStates=true')
      .then((res) => setCities(res.data || []))
      .catch(() => setNote('The city list could not be loaded. Close and open this again to choose a city.'));
  }, []);

  const options = useMemo(() => {
    const list = cities.map((c) => ({ city: c.name, state: c.stateName || '' }));
    // A PIN can give a place that is not in the city list: keep it selectable.
    const known = !value.city || list.some((c) => c.city === value.city && c.state === value.state);
    return known ? list : [{ city: value.city, state: value.state }, ...list];
  }, [cities, value.city, value.state]);

  const onPin = async (raw) => {
    const pinCode = raw.replace(/\D+/g, '').slice(0, 6);
    latestPin.current = pinCode;
    setNote('');
    onChange({ pinCode });
    if (pinCode.length !== 6) return;
    let place = null;
    try {
      const res = await api(`/geo/pin-codes/lookup/${pinCode}`);
      place = res.resolved || null;
    } catch {
      // Same as a PIN that is not listed: the city can still be chosen.
    }
    if (latestPin.current !== pinCode) return; // changed again meanwhile
    const city = place?.cityName || place?.districtName || '';
    if (city) onChange({ city, state: place.stateName || '' });
    else setNote('We could not find the city for this PIN. Please choose it below.');
  };

  const onCity = (key) => {
    const [city = '', state = ''] = key.split('|');
    latestPin.current = '';
    setNote('');
    // A PIN of another state can't belong to the new city.
    const pinIsElsewhere = city && value.state && value.state !== state;
    onChange({ city, state, ...(pinIsElsewhere ? { pinCode: '' } : {}) });
  };

  return (
    <>
      <div className="field">
        <label htmlFor="cd-worker-pin">PIN Code</label>
        <input
          id="cd-worker-pin"
          inputMode="numeric"
          placeholder="6-digit PIN fills the city"
          value={value.pinCode}
          disabled={disabled}
          onChange={(e) => onPin(e.target.value)}
        />
        {note ? <p className="cd-form-hint" role="status">{note}</p> : null}
      </div>
      <div className="field">
        <label htmlFor="cd-worker-city">City</label>
        <AdaptiveSelect
          id="cd-worker-city"
          aria-label="City"
          value={value.city ? keyOf(value.city, value.state) : ''}
          disabled={disabled}
          onChange={(e) => onCity(e.target.value)}
        >
          <option value="">Type or select city…</option>
          {options.map((c) => (
            <option key={keyOf(c.city, c.state)} value={keyOf(c.city, c.state)}>
              {c.state ? `${c.city}, ${c.state}` : c.city}
            </option>
          ))}
        </AdaptiveSelect>
        {!value.city && providerCity ? (
          <p className="cd-form-hint">Until this is filled in, the list shows the provider’s city, {providerCity}.</p>
        ) : null}
      </div>
    </>
  );
}
