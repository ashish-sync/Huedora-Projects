import { useCallback, useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../shared/api.js';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import LocationCascade from '../../components/ui/LocationCascade.jsx';

/** Uppercase A–Z / 0–9 only, capped length. */
function geoToken(raw, max = 8) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, max);
}

/**
 * Nomenclature:
 *   Code → {STATE3}-{PLACE}   e.g. MAH-THANE, DEL-SOUTHK
 *   Name → {Place} Territory  (+N when multiple coverage areas)
 */
export function buildTerritoryNomenclature({
  stateName = '',
  placeName = '',
  extraCount = 0,
  existingCodes = [],
} = {}) {
  const st = geoToken(stateName, 3) || 'IND';
  const pl = geoToken(placeName, 8) || 'AREA';
  const taken = new Set(
    (existingCodes || []).map((c) => String(c || '').trim().toUpperCase()).filter(Boolean),
  );

  let base = `${st}-${pl}`.slice(0, 14);
  let code = base;
  let n = 2;
  while (taken.has(code) && n < 100) {
    const suffix = String(n);
    code = `${base.slice(0, Math.max(1, 14 - suffix.length - 1))}-${suffix}`;
    n += 1;
  }

  const placeLabel = String(placeName || '').trim() || 'Coverage';
  const name = extraCount > 0
    ? `${placeLabel} +${extraCount} Territory`
    : `${placeLabel} Territory`;

  return { code, name };
}

/**
 * Client Territory master — named coverage (districts and/or cities).
 * API remains /client-hqs; distinct from Device / HCW Base.
 */
export default function ClientHqPanel({ clientId, disabled = false }) {
  const [rows, setRows] = useState([]);
  const [query, setQuery] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [codeManual, setCodeManual] = useState(false);
  const [nameManual, setNameManual] = useState(false);
  const [coverageMode, setCoverageMode] = useState('district'); // district | city
  const [pick, setPick] = useState({});
  const [districtIds, setDistrictIds] = useState([]);
  const [districtNames, setDistrictNames] = useState([]);
  const [cityIds, setCityIds] = useState([]);
  const [cityNames, setCityNames] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!clientId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api(`/client-hqs?clientId=${encodeURIComponent(clientId)}`);
      setRows(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load Client Territories');
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => {
      const hay = [
        row.code,
        row.name,
        ...(row.districtNames || []),
        ...(row.cityNames || []),
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [rows, query]);

  const coverageLabel = (row) => {
    const parts = [];
    const d = (row.districtNames || []).filter(Boolean);
    const c = (row.cityNames || []).filter(Boolean);
    if (d.length) parts.push(`${d.length} district${d.length === 1 ? '' : 's'}`);
    if (c.length) parts.push(`${c.length} cit${c.length === 1 ? 'y' : 'ies'}`);
    if (!parts.length) return '—';
    const detail = [...d, ...c].slice(0, 4).join(', ');
    const more = d.length + c.length > 4 ? '…' : '';
    return `${parts.join(' · ')} — ${detail}${more}`;
  };

  /** Merge chip lists with the current cascade selection (so Create works without a separate Add click). */
  const resolveCoverage = useCallback(() => {
    const nextDistrictIds = [...districtIds];
    const nextDistrictNames = [...districtNames];
    const nextCityIds = [...cityIds];
    const nextCityNames = [...cityNames];

    if (coverageMode === 'district') {
      const districtId = String(pick.districtId || '').trim();
      const districtName = String(pick.district || '').trim();
      if (districtId && !nextDistrictIds.some((id) => String(id) === districtId)) {
        nextDistrictIds.push(districtId);
        nextDistrictNames.push(districtName || districtId);
      }
    } else {
      const cityId = String(pick.cityId || '').trim();
      const cityName = String(pick.city || '').trim();
      if (cityId && !nextCityIds.some((id) => String(id) === cityId)) {
        nextCityIds.push(cityId);
        nextCityNames.push(cityName || cityId);
      }
    }

    return {
      districtIds: nextDistrictIds,
      districtNames: nextDistrictNames,
      cityIds: nextCityIds,
      cityNames: nextCityNames,
    };
  }, [coverageMode, pick, districtIds, districtNames, cityIds, cityNames]);

  const nomenclatureSource = useMemo(() => {
    const coverage = (() => {
      const nextDistrictNames = [...districtNames];
      const nextCityNames = [...cityNames];
      if (coverageMode === 'district' && pick.district) {
        const d = String(pick.district).trim();
        if (d && !nextDistrictNames.includes(d)) nextDistrictNames.push(d);
      }
      if (coverageMode === 'city' && pick.city) {
        const c = String(pick.city).trim();
        if (c && !nextCityNames.includes(c)) nextCityNames.push(c);
      }
      return { districtNames: nextDistrictNames, cityNames: nextCityNames };
    })();

    const placeName = coverageMode === 'city'
      ? (coverage.cityNames[0] || String(pick.city || '').trim())
      : (coverage.districtNames[0] || String(pick.district || '').trim());
    const totalPlaces = coverage.districtNames.length + coverage.cityNames.length;
    const extraCount = Math.max(0, totalPlaces - 1);

    return {
      stateName: String(pick.state || '').trim(),
      placeName,
      extraCount,
    };
  }, [coverageMode, pick, districtNames, cityNames]);

  useEffect(() => {
    if (!nomenclatureSource.placeName) {
      if (!codeManual) setCode('');
      if (!nameManual) setName('');
      return;
    }
    const generated = buildTerritoryNomenclature({
      ...nomenclatureSource,
      existingCodes: rows.map((row) => row.code),
    });
    if (!codeManual) setCode(generated.code);
    if (!nameManual) setName(generated.name);
  }, [nomenclatureSource, rows, codeManual, nameManual]);

  const addCoverage = () => {
    if (coverageMode === 'district') {
      const districtId = String(pick.districtId || '').trim();
      const districtName = String(pick.district || '').trim();
      if (!districtId) {
        setError('Select a district (not “All districts”).');
        return;
      }
      if (districtIds.some((id) => String(id) === districtId)) {
        setError('District already linked.');
        return;
      }
      setDistrictIds((prev) => [...prev, districtId]);
      setDistrictNames((prev) => [...prev, districtName || districtId]);
      setPick((prev) => ({ ...prev, districtId: '', district: '', cityId: '', city: '' }));
      setError('');
      return;
    }

    const cityId = String(pick.cityId || '').trim();
    const cityName = String(pick.city || '').trim();
    if (!cityId) {
      setError('Select a city to add.');
      return;
    }
    if (cityIds.some((id) => String(id) === cityId)) {
      setError('City already linked.');
      return;
    }
    setCityIds((prev) => [...prev, cityId]);
    setCityNames((prev) => [...prev, cityName || cityId]);
    setPick((prev) => ({ ...prev, cityId: '', city: '' }));
    setError('');
  };

  const removeDistrict = (districtId) => {
    const idx = districtIds.findIndex((id) => String(id) === String(districtId));
    if (idx < 0) return;
    setDistrictIds((prev) => prev.filter((_, i) => i !== idx));
    setDistrictNames((prev) => prev.filter((_, i) => i !== idx));
  };

  const removeCity = (cityId) => {
    const idx = cityIds.findIndex((id) => String(id) === String(cityId));
    if (idx < 0) return;
    setCityIds((prev) => prev.filter((_, i) => i !== idx));
    setCityNames((prev) => prev.filter((_, i) => i !== idx));
  };

  const resetForm = () => {
    setCode('');
    setName('');
    setCodeManual(false);
    setNameManual(false);
    setDistrictIds([]);
    setDistrictNames([]);
    setCityIds([]);
    setCityNames([]);
    setPick({});
    setCoverageMode('district');
  };

  const create = async () => {
    if (!clientId || disabled) return;
    const coverage = resolveCoverage();
    if (!coverage.districtIds.length && !coverage.cityIds.length) {
      setError(
        coverageMode === 'district'
          ? 'Select a district (not “All districts”), or add coverage first.'
          : 'Select a city, or add coverage first.',
      );
      return;
    }

    const generated = buildTerritoryNomenclature({
      stateName: String(pick.state || '').trim(),
      placeName: coverageMode === 'city'
        ? (coverage.cityNames[0] || '')
        : (coverage.districtNames[0] || ''),
      extraCount: Math.max(0, coverage.districtNames.length + coverage.cityNames.length - 1),
      existingCodes: rows.map((row) => row.code),
    });
    const finalCode = (codeManual ? code : generated.code).trim().toUpperCase();
    const finalName = (nameManual ? name : generated.name).trim();
    if (!finalCode || !finalName) {
      setError('Code and name could not be generated — select coverage first.');
      return;
    }

    setSaving(true);
    setError('');
    setMsg('');
    try {
      await api('/client-hqs', {
        method: 'POST',
        body: {
          clientId,
          code: finalCode,
          name: finalName,
          districtIds: coverage.districtIds,
          districtNames: coverage.districtNames,
          cityIds: coverage.cityIds,
          cityNames: coverage.cityNames,
        },
      });
      resetForm();
      setMsg('Client Territory created.');
      await load();
    } catch (err) {
      setError(err.message || 'Could not create Client Territory');
    } finally {
      setSaving(false);
    }
  };

  if (!clientId) {
    return (
      <p className="meta-text">Save Client Information first so the company exists.</p>
    );
  }

  const pickReady = coverageMode === 'district'
    ? Boolean(String(pick.districtId || '').trim())
    : Boolean(String(pick.cityId || '').trim());
  const hasCoverage = districtIds.length > 0 || cityIds.length > 0 || pickReady;
  const canCreate = Boolean(hasCoverage && code.trim() && name.trim() && !disabled);

  return (
    <div className="client-hq-panel client-hq-panel--form" aria-label="Client Territories">
      {loading ? <p className="meta-text">Loading territories…</p> : null}
      {error ? <p className="form-error">{error}</p> : null}
      {msg ? <p className="ok-text">{msg}</p> : null}

      {rows.length > 0 ? (
        <section className="client-hq-panel__section" aria-label="Existing Client Territories">
          <div className="client-hq-panel__section-head">
            <h4 className="client-hq-panel__section-title">Existing</h4>
            <span className="meta-text">
              {`${rows.length} territor${rows.length === 1 ? 'y' : 'ies'}`}
            </span>
          </div>
          <Input
            label="Search"
            value={query}
            disabled={disabled}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by code, name, district, or city"
            containerClassName="client-hq-panel__search"
          />
          {filteredRows.length === 0 ? (
            <p className="client-hq-panel__empty">No territories match this search.</p>
          ) : (
            <div className="table-wrap client-hq-panel__table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Name</th>
                    <th>Coverage</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.map((row) => (
                    <tr key={row.id}>
                      <td><code>{row.code}</code></td>
                      <td>{row.name}</td>
                      <td>{coverageLabel(row)}</td>
                      <td>{row.isActive === false ? 'Inactive' : 'Active'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      <section className="client-hq-panel__section client-hq-panel__section--form" aria-label="Add Client Territory">
        <div className={`client-hq-panel__geo-row${coverageMode === 'city' ? ' client-hq-panel__geo-row--city' : ''}`}>
          <label className="field client-hq-panel__mode-field">
            <span>Coverage type</span>
            <select
              className="field-input"
              value={coverageMode}
              disabled={disabled || saving}
              onChange={(e) => {
                setCoverageMode(e.target.value);
                setPick({});
                setCodeManual(false);
                setNameManual(false);
                setError('');
              }}
              aria-label="Coverage type"
            >
              <option value="district">District</option>
              <option value="city">City</option>
            </select>
          </label>
          <LocationCascade
            value={pick}
            onChange={(next) => {
              setPick(next);
              setCodeManual(false);
              setNameManual(false);
            }}
            showDistrict
            showCity={coverageMode === 'city'}
            showPin={false}
            showZone={false}
            districtRequired
            disabled={disabled || saving}
          />
          <Button
            type="button"
            variant="secondary"
            size="compact"
            disabled={disabled || saving || !pickReady}
            onClick={addCoverage}
            title="Optional — use when adding more than one district or city"
          >
            Add more
          </Button>
        </div>

        {(districtIds.length > 0 || cityIds.length > 0) ? (
          <div className="client-hq-panel__chips" aria-label="Coverage list">
            {districtIds.map((id, idx) => (
              <button
                key={`d-${id}`}
                type="button"
                className="client-hq-panel__chip client-hq-panel__chip--district"
                disabled={disabled || saving}
                onClick={() => removeDistrict(id)}
                title={`Remove district ${districtNames[idx] || id}`}
              >
                District · {districtNames[idx] || id}
                <X size={12} aria-hidden="true" />
              </button>
            ))}
            {cityIds.map((id, idx) => (
              <button
                key={`c-${id}`}
                type="button"
                className="client-hq-panel__chip"
                disabled={disabled || saving}
                onClick={() => removeCity(id)}
                title={`Remove city ${cityNames[idx] || id}`}
              >
                City · {cityNames[idx] || id}
                <X size={12} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : null}

        <div className="client-hq-panel__form-grid client-hq-panel__form-grid--identity">
          <Input
            label="Code"
            required
            value={code}
            disabled={disabled || saving || !hasCoverage}
            onChange={(e) => {
              setCodeManual(true);
              setCode(e.target.value.toUpperCase());
            }}
            placeholder="Auto from coverage"
            maxLength={16}
            hint={codeManual ? 'Manual override' : 'Auto: STATE-PLACE'}
            containerClassName="client-hq-panel__code"
          />
          <Input
            label="Name"
            required
            value={name}
            disabled={disabled || saving || !hasCoverage}
            onChange={(e) => {
              setNameManual(true);
              setName(e.target.value);
            }}
            placeholder="Auto from coverage"
            hint={nameManual ? 'Manual override' : 'Auto: {Place} Territory'}
            containerClassName="client-hq-panel__name"
          />
        </div>

        <div className="client-hq-panel__footer">
          <p className="meta-text client-hq-panel__hint">
            Pick a district/city — Code and Name fill automatically
            {hasCoverage ? ' (editable if needed)' : ''}.
          </p>
          <Button
            type="button"
            variant="primary"
            size="compact"
            loading={saving}
            disabled={!canCreate}
            onClick={create}
          >
            Create territory
          </Button>
        </div>
      </section>
    </div>
  );
}
