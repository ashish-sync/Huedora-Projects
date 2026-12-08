import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../shared/api.js';
import { HealthcareWorkerMultiSelect } from '../camps/components/HealthcareWorkerMultiSelect.jsx';
import '../camps/components/programConfigPanels.css';

function typeLabel(type) {
  if (!type) return '';
  return String(type.label || '').trim()
    || (type.code ? `${type.name} (${type.code})` : type.name)
    || String(type._id || '');
}

/**
 * Programme device needs — device names only (Healthcare Worker–style multi-select).
 * Qty is not collected in Program Configuration; API rows keep qty=1 for compatibility.
 */
export default function ClientMasterDeviceMappingPanel({
  clientId,
  clientMasterId = '',
  disabled = false,
}) {
  const [deviceTypes, setDeviceTypes] = useState([]);
  const [requirements, setRequirements] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const typeById = useMemo(() => {
    const map = new Map();
    for (const type of deviceTypes || []) {
      map.set(String(type._id), type);
    }
    return map;
  }, [deviceTypes]);

  const idByLabel = useMemo(() => {
    const map = new Map();
    for (const type of deviceTypes || []) {
      const label = typeLabel(type);
      if (!label) continue;
      map.set(label.toLowerCase(), String(type._id));
    }
    return map;
  }, [deviceTypes]);

  const optionLabels = useMemo(
    () => (deviceTypes || []).map(typeLabel).filter(Boolean),
    [deviceTypes],
  );

  const selectedLabels = useMemo(() => {
    return (requirements || []).map((row) => {
      const type = typeById.get(String(row.deviceMasterId));
      return typeLabel(type)
        || String(row.deviceMasterName || '').trim()
        || String(row.deviceMasterId);
    }).filter(Boolean);
  }, [requirements, typeById]);

  const load = useCallback(async () => {
    if (!clientId) return;
    setLoading(true);
    setError('');
    try {
      const requests = [api('/device-schedule/device-types')];
      if (clientMasterId) {
        requests.push(api(`/device-schedule/programmes/${clientMasterId}/device-requirements`));
      }
      const [typeRes, reqRes] = await Promise.all(requests);
      setDeviceTypes(typeRes.data || []);
      setRequirements(
        clientMasterId
          ? (reqRes?.data || []).map((row) => ({
            deviceMasterId: String(row.deviceMasterId),
            deviceMasterName: String(row.deviceMasterName || '').trim(),
            qty: 1,
            mandatory: row.mandatory !== false,
          }))
          : [],
      );
    } catch (err) {
      setError(err.message || 'Failed to load device types');
    } finally {
      setLoading(false);
    }
  }, [clientId, clientMasterId]);

  useEffect(() => {
    load();
  }, [load]);

  const persist = useCallback(async (nextRequirements) => {
    if (!clientId || disabled || !clientMasterId) return;
    setSaving(true);
    setError('');
    try {
      await api(`/device-schedule/programmes/${clientMasterId}/device-requirements`, {
        method: 'PUT',
        body: { clientId, requirements: nextRequirements },
      });
      setRequirements(nextRequirements);
    } catch (err) {
      setError(err.message || 'Could not save device type');
      await load();
    } finally {
      setSaving(false);
    }
  }, [clientId, clientMasterId, disabled, load]);

  const handleChange = async (nextLabels) => {
    const next = [];
    const seen = new Set();
    const unmatched = [];
    for (const label of nextLabels || []) {
      const key = String(label || '').trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      const deviceMasterId = idByLabel.get(key);
      if (!deviceMasterId) {
        unmatched.push(String(label).trim());
        continue;
      }
      seen.add(key);
      next.push({
        deviceMasterId,
        deviceMasterName: String(label).trim(),
        qty: 1,
        mandatory: true,
      });
    }
    if (unmatched.length) {
      setError(`Could not match device type: ${unmatched.join(', ')}`);
      return;
    }
    await persist(next);
  };

  const locked = disabled || saving || loading || !clientMasterId;

  if (!clientId) {
    return (
      <div className="cm-device-req cm-device-req--field" aria-label="Device type">
        <span className="cm-device-req__label">Device type</span>
        <p className="meta-text">Save Client Information first.</p>
      </div>
    );
  }

  if (!clientMasterId) {
    return (
      <div className="cm-device-req cm-device-req--field" aria-label="Device type">
        <span className="cm-device-req__label">Device type</span>
        <p className="meta-text">Save Program Configuration first.</p>
      </div>
    );
  }

  return (
    <div className="cm-device-req cm-device-req--field cm-device-req--multi" aria-label="Device type">
      <HealthcareWorkerMultiSelect
        id="client-master-device-type-select"
        label="Device type"
        options={optionLabels}
        value={selectedLabels}
        disabled={locked}
        error={error}
        placeholder="Select device…"
        searchPlaceholder="Search devices..."
        emptyMessage="No matching devices"
        applyOnOutsideClick
        onChange={handleChange}
      />
    </div>
  );
}
