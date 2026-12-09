import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, RotateCcw, Save } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { clientOneApi } from './clientOneApi.js';

export const VISIBILITY_TIERS = Object.freeze([
  { key: 'zonal', label: 'Zonal' },
  { key: 'regional', label: 'Regional' },
  { key: 'area', label: 'Area' },
  { key: 'territory', label: 'Territory' },
]);

export const DEFAULT_VISIBILITY_MODULES = Object.freeze([
  { key: 'dashboard', label: 'Operations Overview', lines: ['Operations', 'Overview'] },
  { key: 'campTracker', label: 'Camps', lines: ['Camps'] },
  { key: 'deviceBooking', label: 'Booking', lines: ['Booking'] },
  { key: 'mis', label: 'Reports', lines: ['Reports'] },
  { key: 'campRequestLink', label: 'User Base', lines: ['User Base'] },
  { key: 'invoices', label: 'Incoming Docs', lines: ['Incoming', 'Docs'] },
  { key: 'poUpload', label: 'Outgoing Docs', lines: ['Outgoing', 'Docs'] },
  { key: 'clinicInsights', label: 'Clinic Insights', lines: ['Clinic', 'Insights'] },
]);

function blankMatrix(modules = DEFAULT_VISIBILITY_MODULES) {
  const row = {};
  for (const mod of modules) row[mod.key] = true;
  return {
    zonal: { ...row },
    regional: { ...row },
    area: { ...row },
    territory: { ...row },
  };
}

export function mergeModuleVisibility(raw, modules = DEFAULT_VISIBILITY_MODULES) {
  const base = blankMatrix(modules);
  if (!raw || typeof raw !== 'object') return base;
  for (const tier of VISIBILITY_TIERS) {
    const src = raw[tier.key];
    if (!src || typeof src !== 'object') continue;
    for (const mod of modules) {
      if (Object.prototype.hasOwnProperty.call(src, mod.key)) {
        base[tier.key][mod.key] = src[mod.key] !== false;
      }
    }
  }
  return base;
}

export default function ClientOneVisibilityMatrix() {
  const [modules, setModules] = useState([...DEFAULT_VISIBILITY_MODULES]);
  const [matrix, setMatrix] = useState(() => blankMatrix());
  const [baseline, setBaseline] = useState(() => blankMatrix());
  const [canEdit, setCanEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedFlash, setSavedFlash] = useState(false);

  const dirty = useMemo(
    () => JSON.stringify(matrix) !== JSON.stringify(baseline),
    [matrix, baseline],
  );

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const data = await clientOneApi.getModuleVisibility();
      const nextModules = Array.isArray(data?.modules) && data.modules.length
        ? data.modules
        : [...DEFAULT_VISIBILITY_MODULES];
      const nextMatrix = mergeModuleVisibility(data?.moduleVisibility, nextModules);
      setModules(nextModules);
      setMatrix(nextMatrix);
      setBaseline(nextMatrix);
      setCanEdit(data?.capabilities?.canEdit === true);
    } catch (err) {
      setError(err?.message || 'Could not load Visibility Matrix');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!savedFlash) return undefined;
    const timer = window.setTimeout(() => setSavedFlash(false), 2200);
    return () => window.clearTimeout(timer);
  }, [savedFlash]);

  function toggleCell(tierKey, moduleKey) {
    if (!canEdit || saving) return;
    setMatrix((prev) => ({
      ...prev,
      [tierKey]: {
        ...prev[tierKey],
        [moduleKey]: prev[tierKey]?.[moduleKey] === false,
      },
    }));
  }

  function resetLocal() {
    setMatrix(baseline);
    setError('');
  }

  async function save() {
    if (!canEdit || saving || !dirty) return;
    setSaving(true);
    setError('');
    try {
      const data = await clientOneApi.updateModuleVisibility(matrix);
      const nextModules = Array.isArray(data?.modules) && data.modules.length
        ? data.modules
        : modules;
      const nextMatrix = mergeModuleVisibility(data?.moduleVisibility, nextModules);
      setModules(nextModules);
      setMatrix(nextMatrix);
      setBaseline(nextMatrix);
      setCanEdit(data?.capabilities?.canEdit !== false);
      setSavedFlash(true);
    } catch (err) {
      setError(err?.message || 'Could not save Visibility Matrix');
    } finally {
      setSaving(false);
    }
  }

  const enabledCount = useMemo(() => {
    let on = 0;
    let total = 0;
    for (const tier of VISIBILITY_TIERS) {
      for (const mod of modules) {
        total += 1;
        if (matrix[tier.key]?.[mod.key] !== false) on += 1;
      }
    }
    return { on, total };
  }, [matrix, modules]);

  return (
    <div className={`c1-visibility-matrix${busy ? ' is-loading' : ''}`}>
      <div className="c1-visibility-matrix__toolbar">
        <div className="c1-visibility-matrix__copy">
          <p className="c1-visibility-matrix__lede">
            Choose what each level sees after Client One login.
          </p>
          <p className="c1-visibility-matrix__hint meta-text">
            Programme Portal permissions stay the master switch · {enabledCount.on}/{enabledCount.total} enabled
          </p>
        </div>
        {canEdit ? (
          <div className="c1-visibility-matrix__actions">
            <Button
              type="button"
              size="compact"
              variant="secondary"
              disabled={!dirty || saving || busy}
              icon={<RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={resetLocal}
            >
              Reset
            </Button>
            <Button
              type="button"
              size="compact"
              disabled={!dirty || saving || busy}
              icon={savedFlash
                ? <Check size={14} strokeWidth={1.75} aria-hidden="true" />
                : <Save size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={save}
            >
              {saving ? 'Saving…' : savedFlash ? 'Saved' : 'Save'}
            </Button>
          </div>
        ) : (
          <p className="c1-visibility-matrix__readonly meta-text">
            View only — Zonal / programme admins can edit
          </p>
        )}
      </div>

      {error ? (
        <div className="c1-inline-alert c1-inline-alert--danger" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="c1-visibility-matrix__board" aria-busy={busy || saving}>
        <table className="c1-visibility-matrix__table">
          <thead>
            <tr>
              <th scope="col" className="c1-visibility-matrix__corner">
                <span className="c1-visibility-matrix__corner-label">Level</span>
              </th>
              {modules.map((mod) => {
                const lines = Array.isArray(mod.lines) && mod.lines.length
                  ? mod.lines
                  : String(mod.label || mod.key).split(/\s+/);
                return (
                  <th key={mod.key} scope="col">
                    <span className="c1-visibility-matrix__mod">
                      {lines.map((line) => (
                        <span key={line} className="c1-visibility-matrix__mod-line">{line}</span>
                      ))}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {VISIBILITY_TIERS.map((tier) => (
              <tr key={tier.key} className={`c1-visibility-matrix__row c1-visibility-matrix__row--${tier.key}`}>
                <th scope="row">
                  <span className={`c1-visibility-matrix__tier c1-visibility-matrix__tier--${tier.key}`}>
                    <span className="c1-visibility-matrix__tier-dot" aria-hidden="true" />
                    {tier.label}
                  </span>
                </th>
                {modules.map((mod) => {
                  const checked = matrix[tier.key]?.[mod.key] !== false;
                  const id = `c1-vis-${tier.key}-${mod.key}`;
                  return (
                    <td key={mod.key}>
                      <label
                        className={`c1-visibility-matrix__check${checked ? ' is-on' : ' is-off'}${!canEdit ? ' is-locked' : ''}`}
                        htmlFor={id}
                      >
                        <input
                          id={id}
                          type="checkbox"
                          checked={checked}
                          disabled={!canEdit || busy || saving}
                          onChange={() => toggleCell(tier.key, mod.key)}
                          aria-label={`${tier.label} ${mod.label}`}
                        />
                        <span className="c1-visibility-matrix__box" aria-hidden="true" />
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
