import { useEffect, useMemo, useState } from 'react';
import { api } from '../../shared/api.js';
import { useAuth } from '../../shared/auth.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import Button from '../../components/ui/Button.jsx';

const ALLOCATION_OPTIONS = [
  { value: 'general', label: 'General' },
  { value: 'shared', label: 'Shared' },
  { value: 'dedicated', label: 'Dedicated' },
];

function deviceMasterIdOf(asset) {
  const raw = asset?.deviceMasterId;
  if (!raw) return '';
  if (typeof raw === 'object') return String(raw._id || raw.id || '');
  return String(raw);
}

function uniqueClientIdsFromProgrammes(programmeIds, catalogue) {
  const wanted = new Set((programmeIds || []).map(String));
  const clientIds = [];
  const seen = new Set();
  for (const row of catalogue || []) {
    const masterId = String(row.clientMasterId || '');
    const clientId = String(row.clientId || '');
    if (!wanted.has(masterId) || !clientId || seen.has(clientId)) continue;
    seen.add(clientId);
    clientIds.push(clientId);
  }
  return clientIds;
}

function programmeIdsForClientIds(clientIds, catalogue) {
  const wanted = new Set((clientIds || []).map(String));
  return (catalogue || [])
    .filter((row) => wanted.has(String(row.clientId)))
    .map((row) => String(row.clientMasterId));
}

function stateIdsFromAsset(asset) {
  if (Array.isArray(asset?.operationalStateIds) && asset.operationalStateIds.length) {
    return asset.operationalStateIds.map(String);
  }
  if (asset?.operationalStateId) return [String(asset.operationalStateId)];
  return [];
}

/**
 * Asset One — booking allocation + State / Covering Districts (geo master).
 * State and Covering Districts are both multi-select.
 */
export default function AssetDeviceSchedulingCard({ asset, onAssetUpdated }) {
  const auth = useAuth();
  const can = typeof auth?.can === 'function' ? auth.can : () => false;
  const canWrite = can('device-schedule:transfer')
    || can('device-schedule:manage')
    || can('assets:write')
    || can('hq:master')
    || can('*');
  const canRead =
    canWrite
    || can('device-schedule:read')
    || can('assets:read')
    || can('*');

  const deviceMasterId = deviceMasterIdOf(asset);

  const [states, setStates] = useState([]);
  const [districts, setDistricts] = useState([]);
  const [programmeOptions, setProgrammeOptions] = useState([]);
  const [stateIds, setStateIds] = useState(() => stateIdsFromAsset(asset));
  const [districtIds, setDistrictIds] = useState(
    Array.isArray(asset?.operationalDistrictIds)
      ? asset.operationalDistrictIds.map(String)
      : [],
  );
  const [allocationType, setAllocationType] = useState(asset?.bookingAllocationType || 'general');
  const [programmeIds, setProgrammeIds] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingProgrammes, setLoadingProgrammes] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);

  const selectedStateNames = useMemo(() => {
    const byId = new Map(
      (states || []).map((row) => [String(row._id), String(row.name || '').trim()]),
    );
    return (stateIds || [])
      .map((id) => byId.get(String(id)) || '')
      .filter(Boolean);
  }, [states, stateIds]);

  const stateNameById = useMemo(() => {
    const map = new Map(
      (states || []).map((row) => [String(row._id), String(row.name || '').trim()]),
    );
    return map;
  }, [states]);

  const districtOptions = useMemo(() => {
    const multiState = stateIds.length > 1;
    return (districts || []).map((row) => {
      const name = String(row.name || '').trim() || String(row._id);
      const stateName = stateNameById.get(String(row.stateId)) || String(row.stateName || '').trim();
      return {
        ...row,
        label: multiState && stateName ? `${name} (${stateName})` : name,
      };
    });
  }, [districts, stateIds.length, stateNameById]);

  const selectedDistrictNames = useMemo(() => {
    const byId = new Map(
      (districtOptions || []).map((row) => [String(row._id), String(row.label || row.name || '').trim()]),
    );
    return (districtIds || [])
      .map((id) => byId.get(String(id)) || '')
      .filter(Boolean);
  }, [districtOptions, districtIds]);

  const isMultiSelect = allocationType === 'general' || allocationType === 'shared';

  useEffect(() => {
    if (!canRead) return;
    api('/geo/states')
      .then((r) => setStates(r.data || []))
      .catch(() => setStates([]));
  }, [canRead]);

  useEffect(() => {
    if (!canRead || !stateIds.length) {
      setDistricts([]);
      return undefined;
    }
    let cancelled = false;
    setLoadingDistricts(true);
    Promise.all(
      stateIds.map((id) => api(`/geo/districts?stateId=${encodeURIComponent(id)}`)),
    )
      .then((responses) => {
        if (cancelled) return;
        const byId = new Map();
        for (const res of responses) {
          for (const row of res.data || []) {
            byId.set(String(row._id), row);
          }
        }
        const rows = [...byId.values()].sort((a, b) => (
          String(a.name || '').localeCompare(String(b.name || ''))
        ));
        setDistricts(rows);
        const valid = new Set(rows.map((row) => String(row._id)));
        setDistrictIds((prev) => prev.filter((id) => valid.has(String(id))));
      })
      .catch(() => {
        if (!cancelled) setDistricts([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDistricts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canRead, stateIds]);

  useEffect(() => {
    if (!canRead || !deviceMasterId) {
      setProgrammeOptions([]);
      return undefined;
    }
    let cancelled = false;
    setLoadingProgrammes(true);
    api(`/device-schedule/device-types/${encodeURIComponent(deviceMasterId)}/bookable-clients`)
      .then((r) => {
        if (cancelled) return;
        const rows = r.data || [];
        setProgrammeOptions(rows);
        const savedClientIds = Array.isArray(asset?.bookingClientIds)
          ? asset.bookingClientIds.map(String)
          : [];
        setProgrammeIds(programmeIdsForClientIds(savedClientIds, rows));
      })
      .catch(() => {
        if (!cancelled) {
          setProgrammeOptions([]);
          setProgrammeIds([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingProgrammes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canRead, deviceMasterId, asset?.bookingClientIds]);

  useEffect(() => {
    setStateIds(stateIdsFromAsset(asset));
    setDistrictIds(
      Array.isArray(asset?.operationalDistrictIds)
        ? asset.operationalDistrictIds.map(String)
        : [],
    );
    setAllocationType(asset?.bookingAllocationType || 'general');
  }, [
    asset?.operationalStateId,
    asset?.operationalStateIds,
    asset?.operationalDistrictIds,
    asset?.bookingAllocationType,
  ]);

  const selectOptions = useMemo(() => {
    const byId = new Map(
      (programmeOptions || []).map((row) => [String(row.clientMasterId), row]),
    );
    for (const id of programmeIds) {
      if (!byId.has(id)) {
        byId.set(id, {
          clientMasterId: id,
          clientId: '',
          programName: id,
          label: id,
          orphan: true,
        });
      }
    }
    return [...byId.values()];
  }, [programmeOptions, programmeIds]);

  if (!canRead || !asset) return null;

  const onAllocationTypeChange = (next) => {
    setAllocationType(next);
    setError('');
    setMsg('');
    if (next === 'dedicated' && programmeIds.length > 1) {
      setProgrammeIds(programmeIds.slice(0, 1));
    }
  };

  const onProgrammeChange = (e) => {
    const raw = e?.target?.value;
    if (allocationType === 'dedicated') {
      const next = Array.isArray(raw) ? raw[0] : raw;
      setProgrammeIds(next ? [String(next)] : []);
      return;
    }
    const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
    setProgrammeIds(list.map(String).filter(Boolean));
  };

  const onStateChange = (e) => {
    const raw = e?.target?.value;
    const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
    setStateIds(list.map(String).filter(Boolean));
    setError('');
    setMsg('');
  };

  const onDistrictChange = (e) => {
    const raw = e?.target?.value;
    const list = Array.isArray(raw) ? raw : (raw ? [raw] : []);
    setDistrictIds(list.map(String).filter(Boolean));
  };

  const save = async () => {
    setError('');
    setMsg('');
    if (!stateIds.length) {
      setError('Select at least one State.');
      return;
    }
    if (!districtIds.length) {
      setError('Select at least one Covering District.');
      return;
    }
    if (allocationType === 'dedicated' && programmeIds.length !== 1) {
      setError('Dedicated requires one client / programme.');
      return;
    }
    const bookingClientIds = uniqueClientIdsFromProgrammes(programmeIds, selectOptions);
    if (programmeIds.length > 0 && bookingClientIds.length === 0) {
      setError('Could not map selection. Re-select and try again.');
      return;
    }
    setBusy(true);
    try {
      await api(`/device-booking/assets/${asset._id}/booking-config`, {
        method: 'PUT',
        body: {
          operationalStateIds: stateIds,
          operationalStateNames: selectedStateNames,
          operationalStateId: stateIds[0] || null,
          operationalStateName: selectedStateNames[0] || '',
          operationalDistrictIds: districtIds,
          operationalDistrictNames: selectedDistrictNames,
          bookingAllocationType: allocationType,
          bookingClientIds,
        },
      });
      setMsg('Saved.');
      onAssetUpdated?.();
    } catch (err) {
      setError(err.message || 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  const programmeSelectValue = allocationType === 'dedicated'
    ? (programmeIds[0] || '')
    : programmeIds;

  const allocationLabel = ALLOCATION_OPTIONS.find((o) => o.value === allocationType)?.label
    || allocationType;

  const selectedLabels = selectOptions
    .filter((row) => programmeIds.includes(String(row.clientMasterId)))
    .map((row) => row.label);

  const savedStateNames = Array.isArray(asset?.operationalStateNames)
    && asset.operationalStateNames.length
    ? asset.operationalStateNames.filter(Boolean)
    : (asset?.operationalStateName ? [asset.operationalStateName] : []);
  const savedDistrictNames = Array.isArray(asset?.operationalDistrictNames)
    ? asset.operationalDistrictNames.filter(Boolean)
    : [];

  return (
    <section className="card asset-detail-card asset-booking-card">
      <div className="asset-booking-card__title-row">
        <h3 className="asset-detail-card-title">Device booking</h3>
        {canWrite ? (
          <Button type="button" variant="primary" size="compact" loading={busy} onClick={save}>
            Save
          </Button>
        ) : null}
      </div>

      {error ? <p className="form-error asset-booking-card__flash">{error}</p> : null}
      {msg ? <p className="ok-text asset-booking-card__flash">{msg}</p> : null}

      {canWrite ? (
        <div className="asset-booking-card__form">
          <div className="asset-booking-card__field">
            <span>Allocation</span>
            <div
              className="asset-booking-card__seg"
              role="radiogroup"
              aria-label="Allocation"
            >
              {ALLOCATION_OPTIONS.map((opt) => {
                const selected = allocationType === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`asset-booking-card__seg-item${selected ? ' is-selected' : ''}`}
                  >
                    <input
                      type="radio"
                      name={`booking-alloc-${asset._id}`}
                      checked={selected}
                      onChange={() => onAllocationTypeChange(opt.value)}
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>

            <span className="asset-booking-card__sublabel">Clients / programmes</span>
            {!deviceMasterId ? (
              <p className="meta-text">Assign Asset Name first.</p>
            ) : loadingProgrammes ? (
              <p className="meta-text">Loading…</p>
            ) : programmeOptions.length === 0 && programmeIds.length === 0 ? (
              <p className="meta-text">None in Program Config for this device.</p>
            ) : (
              <AdaptiveSelect
                multiple={isMultiSelect}
                className="asset-booking-card__select"
                name="bookingProgrammeIds"
                placeholder="Select…"
                value={programmeSelectValue}
                onChange={onProgrammeChange}
                aria-label="Allocation clients"
              >
                {allocationType === 'dedicated' ? (
                  <option value="">Select…</option>
                ) : null}
                {selectOptions.map((row) => (
                  <option key={row.clientMasterId} value={row.clientMasterId}>
                    {row.label}
                  </option>
                ))}
              </AdaptiveSelect>
            )}
          </div>

          <div className="asset-booking-card__geo-row">
            <div className="asset-booking-card__field">
              <span>State</span>
              <AdaptiveSelect
                multiple
                className="asset-booking-card__select"
                name="operationalStateIds"
                placeholder="Select state(s)…"
                value={stateIds}
                onChange={onStateChange}
                aria-label="State"
              >
                {states.map((row) => (
                  <option key={row._id} value={row._id}>
                    {row.name}
                  </option>
                ))}
              </AdaptiveSelect>
            </div>

            <div className="asset-booking-card__field">
              <span>Covering Districts</span>
              {!stateIds.length ? (
                <p className="meta-text">Select a State first.</p>
              ) : loadingDistricts ? (
                <p className="meta-text">Loading districts…</p>
              ) : districtOptions.length === 0 ? (
                <p className="meta-text">No districts found for the selected state(s).</p>
              ) : (
                <AdaptiveSelect
                  multiple
                  className="asset-booking-card__select"
                  name="coveringDistrictIds"
                  placeholder="Select district(s)…"
                  value={districtIds}
                  onChange={onDistrictChange}
                  aria-label="Covering Districts"
                >
                  {districtOptions.map((row) => (
                    <option key={row._id} value={row._id}>
                      {row.label}
                    </option>
                  ))}
                </AdaptiveSelect>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="asset-detail-facts" role="list">
          <div className="asset-detail-fact" role="listitem">
            <span className="asset-detail-fact-label">Allocation</span>
            <span className="asset-detail-fact-value">{allocationLabel}</span>
          </div>
          <div className="asset-detail-fact" role="listitem">
            <span className="asset-detail-fact-label">Clients</span>
            <span className="asset-detail-fact-value">
              {selectedLabels.length ? selectedLabels.join(', ') : '—'}
            </span>
          </div>
          <div className="asset-detail-fact" role="listitem">
            <span className="asset-detail-fact-label">State</span>
            <span className="asset-detail-fact-value">
              {(selectedStateNames.length ? selectedStateNames : savedStateNames).length
                ? (selectedStateNames.length ? selectedStateNames : savedStateNames).join(', ')
                : '—'}
            </span>
          </div>
          <div className="asset-detail-fact" role="listitem">
            <span className="asset-detail-fact-label">Covering Districts</span>
            <span className="asset-detail-fact-value">
              {(selectedDistrictNames.length ? selectedDistrictNames : savedDistrictNames).length
                ? (selectedDistrictNames.length ? selectedDistrictNames : savedDistrictNames).join(', ')
                : '—'}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
