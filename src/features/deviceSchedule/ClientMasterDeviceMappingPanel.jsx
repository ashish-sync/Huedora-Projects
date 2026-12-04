import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../shared/api.js';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import '../camps/components/programConfigPanels.css';

/**
 * Programme device needs — type + qty (inline Program Configuration field).
 */
export default function ClientMasterDeviceMappingPanel({
  clientId,
  clientMasterId = '',
  disabled = false,
}) {
  const [deviceTypes, setDeviceTypes] = useState([]);
  const [requirements, setRequirements] = useState([]);
  const [reqTypeId, setReqTypeId] = useState('');
  const [reqQty, setReqQty] = useState('1');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const typeNameById = useMemo(() => {
    const map = new Map();
    for (const type of deviceTypes || []) {
      map.set(String(type._id), type.name || String(type._id));
    }
    return map;
  }, [deviceTypes]);

  const availableTypes = useMemo(() => {
    const taken = new Set(requirements.map((row) => String(row.deviceMasterId)));
    return (deviceTypes || []).filter((type) => !taken.has(String(type._id)));
  }, [deviceTypes, requirements]);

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
            qty: Math.max(1, Number(row.qty) || 1),
            mandatory: row.mandatory !== false,
          }))
          : [],
      );
    } catch (err) {
      setError(err.message || 'Failed to load device requirements');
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

  const addRequirement = async () => {
    if (!reqTypeId) {
      setError('Select a device type.');
      return;
    }
    if (requirements.some((row) => String(row.deviceMasterId) === String(reqTypeId))) {
      setError('Device type already added.');
      return;
    }
    const next = [
      ...requirements,
      {
        deviceMasterId: String(reqTypeId),
        qty: Math.max(1, Number(reqQty) || 1),
        mandatory: true,
      },
    ];
    setReqTypeId('');
    setReqQty('1');
    setError('');
    await persist(next);
  };

  const removeRequirement = async (deviceMasterId) => {
    const next = requirements.filter(
      (item) => String(item.deviceMasterId) !== String(deviceMasterId),
    );
    await persist(next);
  };

  const updateQty = async (deviceMasterId, qty) => {
    const next = requirements.map((item) => (
      String(item.deviceMasterId) === String(deviceMasterId)
        ? { ...item, qty }
        : item
    ));
    setRequirements(next);
    await persist(next);
  };

  const locked = disabled || saving;

  return (
    <div className="cm-device-req cm-device-req--field" aria-label="Device type">
      <span className="cm-device-req__label">Device type</span>

      {!clientId ? (
        <p className="meta-text">Save Client Information first.</p>
      ) : !clientMasterId ? (
        <p className="meta-text">Save Program Configuration first.</p>
      ) : (
        <>
          {loading ? <p className="meta-text">Loading…</p> : null}
          {error ? <p className="form-error">{error}</p> : null}

          <div className="cm-device-req__rows">
            {requirements.map((row) => {
              const name = typeNameById.get(String(row.deviceMasterId)) || row.deviceMasterId;
              return (
                <div key={row.deviceMasterId} className="cm-device-req__row">
                  <span className="cm-device-req__value" title={name}>{name}</span>
                  <input
                    className="field-input cm-device-req__qty"
                    inputMode="numeric"
                    aria-label={`Quantity for ${name}`}
                    value={String(row.qty)}
                    disabled={locked}
                    onChange={(e) => {
                      const qty = Math.max(1, Number(String(e.target.value).replace(/\D/g, '')) || 1);
                      setRequirements((prev) => prev.map((item) => (
                        String(item.deviceMasterId) === String(row.deviceMasterId)
                          ? { ...item, qty }
                          : item
                      )));
                    }}
                    onBlur={(e) => {
                      const qty = Math.max(1, Number(String(e.target.value).replace(/\D/g, '')) || 1);
                      updateQty(row.deviceMasterId, qty);
                    }}
                  />
                  <button
                    type="button"
                    className="btn secondary btn-compact cm-device-req__action"
                    disabled={locked}
                    aria-label={`Remove ${name}`}
                    title="Remove"
                    onClick={() => removeRequirement(row.deviceMasterId)}
                  >
                    ×
                  </button>
                </div>
              );
            })}

            <div className="cm-device-req__row">
              <AdaptiveSelect
                className="cm-device-req__type"
                name="reqDeviceType"
                value={reqTypeId}
                disabled={locked || availableTypes.length === 0}
                onChange={(e) => setReqTypeId(e.target.value)}
                aria-label="Device type"
                placeholder="Select type…"
              >
                <option value="">Select type…</option>
                {availableTypes.map((type) => (
                  <option key={type._id} value={type._id}>{type.name}</option>
                ))}
              </AdaptiveSelect>
              <input
                className="field-input cm-device-req__qty"
                inputMode="numeric"
                aria-label="Quantity"
                value={reqQty}
                disabled={locked}
                onChange={(e) => setReqQty(e.target.value.replace(/\D/g, '') || '1')}
              />
              <button
                type="button"
                className="btn secondary btn-compact cm-device-req__action"
                disabled={locked || !reqTypeId}
                onClick={addRequirement}
              >
                Add
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
