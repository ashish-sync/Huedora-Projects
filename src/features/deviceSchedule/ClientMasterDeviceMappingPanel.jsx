import { useEffect, useState } from 'react';
import { api } from '../../shared/api.js';
import { HealthcareWorkerMultiSelect } from '../camps/components/HealthcareWorkerMultiSelect.jsx';
import '../camps/components/programConfigPanels.css';

const keyOf = (label) => String(label || '').trim().toLowerCase();

function typeLabel(type) {
  return String(type.label || '').trim()
    || (type.code ? `${type.name} (${type.code})` : type.name)
    || String(type._id || '');
}

/** Devices a programme needs, by name. The page keeps the choice and saves it with Program Configuration. */
export default function ClientMasterDeviceMappingPanel({ value = [], onChange, disabled = false, error = '' }) {
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api('/device-schedule/device-types').then(
      ({ data }) => { if (!cancelled) setTypes(data || []); },
      (err) => { if (!cancelled) setLoadError(err.message || 'Could not load device types'); },
    ).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  function change(labels) {
    const byLabel = new Map([
      ...types.map((type) => [keyOf(typeLabel(type)), { deviceMasterId: String(type._id), deviceMasterName: typeLabel(type), qty: 1, mandatory: true }]),
      // A saved device that is no longer in the list keeps its place.
      ...value.map((row) => [keyOf(row.deviceMasterName), row]),
    ]);
    onChange(labels.map((label) => byLabel.get(keyOf(label))).filter(Boolean));
  }

  return (
    <div className="cm-device-req cm-device-req--field cm-device-req--multi">
      <HealthcareWorkerMultiSelect
        id="client-master-device-type-select"
        label="Device type"
        options={types.map(typeLabel).filter(Boolean)}
        value={value.map((row) => row.deviceMasterName)}
        disabled={disabled || loading}
        error={error || loadError}
        placeholder="Select device…"
        searchPlaceholder="Search devices..."
        emptyMessage="No matching devices"
        applyOnOutsideClick
        onChange={change}
      />
    </div>
  );
}
