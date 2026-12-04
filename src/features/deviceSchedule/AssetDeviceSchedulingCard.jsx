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

/**
 * Asset One — Device base + booking allocation.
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

  const [hqOptions, setHqOptions] = useState([]);
  const [programmeOptions, setProgrammeOptions] = useState([]);
  const [hqId, setHqId] = useState(asset?.operationalHqId || '');
  const [allocationType, setAllocationType] = useState(asset?.bookingAllocationType || 'general');
  const [programmeIds, setProgrammeIds] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingProgrammes, setLoadingProgrammes] = useState(false);

  const selectedHq = useMemo(
    () => hqOptions.find((h) => String(h._id) === String(hqId)) || null,
    [hqOptions, hqId],
  );

  useEffect(() => {
    if (!canRead) return;
    api('/hq-masters?limit=200&isActive=true')
      .then((r) => setHqOptions(r.data || []))
      .catch(() => setHqOptions([]));
  }, [canRead]);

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
    setHqId(asset?.operationalHqId || '');
    setAllocationType(asset?.bookingAllocationType || 'general');
  }, [asset?.operationalHqId, asset?.bookingAllocationType]);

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
    if (next === 'general') {
      setProgrammeIds([]);
    } else if (next === 'dedicated' && programmeIds.length > 1) {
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

  const save = async () => {
    setError('');
    setMsg('');
    if (!hqId) {
      setError('Select a Device / HCW Base.');
      return;
    }
    if (allocationType === 'dedicated' && programmeIds.length !== 1) {
      setError('Dedicated requires one Division / Therapy.');
      return;
    }
    const bookingClientIds = allocationType === 'general'
      ? []
      : uniqueClientIdsFromProgrammes(programmeIds, selectOptions);
    if (allocationType !== 'general' && programmeIds.length > 0 && bookingClientIds.length === 0) {
      setError('Could not map Division / Therapy. Re-select and try again.');
      return;
    }
    setBusy(true);
    try {
      await api(`/device-booking/assets/${asset._id}/booking-config`, {
        method: 'PUT',
        body: {
          operationalHqId: hqId,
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
          <label className="field asset-booking-card__field">
            <span>Device / HCW Base</span>
            <select
              className="tylo-select"
              value={hqId || ''}
              onChange={(e) => setHqId(e.target.value)}
            >
              <option value="">Select…</option>
              {hqOptions.map((hq) => (
                <option key={hq._id} value={hq._id}>
                  {hq.code} — {hq.name}
                </option>
              ))}
            </select>
          </label>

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
          </div>

          {allocationType !== 'general' ? (
            <label className="field asset-booking-card__field">
              <span>Division / Therapy</span>
              {!deviceMasterId ? (
                <p className="meta-text">Assign Asset Name first.</p>
              ) : loadingProgrammes ? (
                <p className="meta-text">Loading…</p>
              ) : programmeOptions.length === 0 && programmeIds.length === 0 ? (
                <p className="meta-text">None in Program Config for this device.</p>
              ) : (
                <AdaptiveSelect
                  multiple={allocationType === 'shared'}
                  className="asset-booking-card__select"
                  name="bookingProgrammeIds"
                  placeholder="Select…"
                  value={programmeSelectValue}
                  onChange={onProgrammeChange}
                  aria-label="Division / Therapy"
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
            </label>
          ) : null}

          {hqOptions.length === 0 ? (
            <p className="meta-text">No Device bases yet. Add under Master One → Device / HCW Base.</p>
          ) : null}
        </div>
      ) : (
        <div className="asset-detail-facts" role="list">
          <div className="asset-detail-fact" role="listitem">
            <span className="asset-detail-fact-label">Device base</span>
            <span className="asset-detail-fact-value">
              {selectedHq
                ? `${selectedHq.code} — ${selectedHq.name}`
                : (asset.operationalHqId || '—')}
            </span>
          </div>
          <div className="asset-detail-fact" role="listitem">
            <span className="asset-detail-fact-label">Allocation</span>
            <span className="asset-detail-fact-value">{allocationLabel}</span>
          </div>
          {allocationType !== 'general' ? (
            <div className="asset-detail-fact" role="listitem">
              <span className="asset-detail-fact-label">Division / Therapy</span>
              <span className="asset-detail-fact-value">
                {programmeIds.length
                  ? selectOptions
                    .filter((row) => programmeIds.includes(String(row.clientMasterId)))
                    .map((row) => row.label)
                    .join(', ')
                  : '—'}
              </span>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
