import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  FolderTree,
  KeyRound,
  MapPin,
  MoreHorizontal,
  Phone,
  Plus,
  ShieldCheck,
  Upload,
  UserRound,
  UserX,
  X,
} from 'lucide-react';
import MasterSearchField from '../../components/masters/MasterSearchField.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import Button from '../../components/ui/Button.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import Input from '../../components/ui/Input.jsx';
import ModalShell from '../../components/ui/ModalShell.jsx';
import { CAMP_ZONE_DEFINITIONS } from '../../constants/geoZones.js';
import { parseCsvTable, readCsvFileText } from '../../shared/csvParse.js';
import { clientOneApi } from './clientOneApi.js';
import ClientOneVisibilityMatrix from './ClientOneVisibilityMatrix.jsx';

export const DESIGNATIONS = Object.freeze(['Zonal', 'Regional', 'Area', 'Territory']);

export function designationsActorMayWrite(capabilities = {}) {
  const role = capabilities.role;
  if (!capabilities.canManage) return [];
  if (role === 'regional') return ['Area', 'Territory'];
  if (role === 'area') return ['Territory'];
  return [...DESIGNATIONS];
}

export function actorMayWriteDesignation(capabilities = {}, designation = '') {
  return designationsActorMayWrite(capabilities).includes(designation);
}

export const DESIGNATION_TO_LEVEL = Object.freeze({
  Zonal: 'zonal',
  Regional: 'regional',
  Area: 'area',
  Territory: 'territory',
});

export const LEVEL_TO_DESIGNATION = Object.freeze({
  zonal: 'Zonal',
  ho: 'Zonal',
  regional: 'Regional',
  area: 'Area',
  territory: 'Territory',
  location: 'Territory',
});

export function normalizeDesignation(member) {
  if (member?.designation && DESIGNATIONS.includes(member.designation)) {
    return member.designation;
  }
  return LEVEL_TO_DESIGNATION[member?.level] || 'Zonal';
}

export function normalizeDesignationInput(val) {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'zonal' || s === 'ho') return 'Zonal';
  if (s === 'regional') return 'Regional';
  if (s === 'area') return 'Area';
  if (s === 'territory' || s === 'location') return 'Territory';
  return '';
}

export function parseCsv(text) {
  if (!text || !String(text).trim()) return [];
  const table = parseCsvTable(text);
  if (!table.headers.length || !table.rows.length) return [];

  const headers = table.headers.map((h) => h.trim().toLowerCase().replace(/[\s_-]+/g, ''));
  const rows = [];
  for (let r = 0; r < table.rows.length; r += 1) {
    const rawRow = table.rows[r];
    if (rawRow.every((val) => !val || !String(val).trim())) continue;
    const obj = {};
    headers.forEach((h, colIdx) => {
      obj[h] = (rawRow[colIdx] || '').trim();
    });
    const desRaw = obj.designation || obj.role || obj.tier || '';
    const normDes = normalizeDesignationInput(desRaw);
    const mobile = (obj.mobile || obj.mobilenumber || obj.phone || '').replace(/\D+/g, '');
    const reportingToMobile = (
      obj.reportingtomobile || obj.reportingto || obj.reportingmanager || obj.reportingmanagermobile || obj.manager || ''
    ).replace(/\D+/g, '');
    const fullName = obj.fullname || obj.name || obj.user || '';

    let error = '';
    if (!fullName) error = 'Name is required';
    else if (!mobile || mobile.length < 10) error = 'Valid 10-digit mobile required';
    else if (!normDes) error = 'Designation must be Zonal, Regional, Area, or Territory';
    else if (normDes !== 'Zonal' && !reportingToMobile) {
      error = `Reporting ${normDes === 'Regional' ? 'Zonal' : normDes === 'Area' ? 'Regional' : 'Area'} mobile required`;
    }

    rows.push({
      _rowIndex: r + 1,
      fullName,
      mobile,
      designation: normDes || desRaw,
      reportingToMobile,
      states: obj.state || obj.states || obj.region || obj.regions || '',
      cities: obj.city || obj.cities || obj.location || obj.locations || '',
      error,
      isValid: !error,
    });
  }
  return rows;
}

function getInitials(name) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function emptyForm(overrides = {}) {
  return {
    fullName: '',
    mobile: '',
    email: '',
    password: '',
    states: [],
    cities: [],
    designation: 'Zonal',
    parentId: '',
    status: 'active',
    ...overrides,
  };
}

function flattenTree(nodes, acc = []) {
  for (const node of nodes || []) {
    acc.push(node);
    if (node.children?.length) flattenTree(node.children, acc);
  }
  return acc;
}

function MemberNode({ node, depth, selectedId, onSelect }) {
  const inactive = node.status === 'inactive';
  const isSelected = selectedId === node.id;
  const initials = getInitials(node.fullName);
  const reportsCount = node.children?.length || 0;
  const des = normalizeDesignation(node);
  const tierClass = des.toLowerCase();

  return (
    <li className={`c1-org-node c1-org-node--${tierClass}${inactive ? ' is-inactive' : ''}`}>
      <button
        type="button"
        className={`c1-org-card${isSelected ? ' is-selected' : ''}`}
        onClick={() => onSelect(node)}
        style={{ '--c1-org-indent': `${Math.max(0, depth) * 16}px` }}
      >
        <span
          className={`c1-org-card__avatar c1-org-card__avatar--${tierClass}`}
          aria-hidden="true"
        >
          {initials}
        </span>
        <span className="c1-org-card__body">
          <span className="c1-org-card__title-row">
            <strong className="c1-org-card__name">{node.fullName}</strong>
            <span className={`c1-level-tag c1-level-tag--${tierClass}`}>
              {des}
            </span>
            <span
              className={`c1-status-dot c1-status-dot--${node.status}`}
              title={node.status === 'inactive' ? 'Inactive' : 'Active'}
              aria-label={node.status === 'inactive' ? 'Inactive status' : 'Active status'}
            />
          </span>
          <span className="c1-org-card__meta">
            {node.mobile ? (
              <span className="c1-org-card__meta-item">
                <Phone size={11} aria-hidden="true" />
                {node.mobile}
              </span>
            ) : null}
          </span>
        </span>
        {reportsCount ? (
          <span className="c1-org-card__count" title={`${reportsCount} direct reports`}>
            {reportsCount} {reportsCount === 1 ? 'report' : 'reports'}
          </span>
        ) : null}
        <ChevronRight size={16} className="c1-org-card__chevron" aria-hidden="true" />
      </button>
      {node.children?.length ? (
        <ul className="c1-org-children">
          {node.children.map((child) => (
            <MemberNode
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export default function ClientOneUserBase() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [userBaseView, setUserBaseView] = useState('organogram');
  const [tree, setTree] = useState([]);
  const [members, setMembers] = useState([]);
  const [capabilities, setCapabilities] = useState({ canManage: false });
  const [selectedId, setSelectedId] = useState(null);
  const [memberMenuOpen, setMemberMenuOpen] = useState(false);
  const memberMenuRef = useRef(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState('create');
  const [form, setForm] = useState(emptyForm());
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [revealedPin, setRevealedPin] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('all');
  const [copiedPin, setCopiedPin] = useState(false);
  const [copiedField, setCopiedField] = useState(null);

  // Bulk import states
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importRows, setImportRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');
  const [copiedAllPins, setCopiedAllPins] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  // Master geography data
  const [masterStates, setMasterStates] = useState([]);
  const [cityCache, setCityCache] = useState({});
  const [loadingCities, setLoadingCities] = useState(false);
  /** States already fetched (or in-flight) — keeps city load effect from looping. */
  const cityFetchKeysRef = useRef(new Set());
  const statesKey = (form.states || []).join('|');

  useEffect(() => {
    let cancelled = false;
    clientOneApi.geoStates()
      .then((data) => {
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          setMasterStates(data);
        }
      })
      .catch(() => {
        // Fallback gracefully from bundled constants
        if (!cancelled) {
          const fallbackStates = Array.from(
            new Set(CAMP_ZONE_DEFINITIONS.flatMap((z) => z.states))
          ).sort().map((name) => ({ name }));
          setMasterStates(fallbackStates);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const fallbackAllStates = useMemo(() => {
    if (masterStates.length) return masterStates;
    return Array.from(
      new Set(CAMP_ZONE_DEFINITIONS.flatMap((z) => z.states))
    ).sort().map((name) => ({ name }));
  }, [masterStates]);

  useEffect(() => {
    setMemberMenuOpen(false);
  }, [selectedId]);

  useEffect(() => {
    if (!memberMenuOpen) return undefined;
    const onPointerDown = (event) => {
      if (!memberMenuRef.current?.contains(event.target)) setMemberMenuOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMemberMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [memberMenuOpen]);

  const selected = useMemo(
    () => members.find((m) => m.id === selectedId) || null,
    [members, selectedId],
  );

  // Selected parent in the form (if any)
  const formParent = useMemo(
    () => (form.parentId ? members.find((m) => m.id === form.parentId) || null : null),
    [members, form.parentId],
  );

  // Available states: scoped to parent's regions if parent has assigned regions
  const availableStates = useMemo(() => {
    if (formParent?.regions?.length) {
      const allowed = new Set(formParent.regions.map((r) => r.toLowerCase()));
      return fallbackAllStates.filter((s) => allowed.has((s.name || s).toLowerCase()));
    }
    return fallbackAllStates;
  }, [formParent, fallbackAllStates]);

  // Load cities when selected states change — Camp One style (by stateId).
  // Never depend on cityCache (that caused a fetch loop).
  useEffect(() => {
    if (!formOpen || !statesKey) {
      setLoadingCities(false);
      return undefined;
    }
    const selectedStates = statesKey.split('|').filter(Boolean);
    const needed = selectedStates.filter((st) => {
      const key = st.toLowerCase();
      return !cityFetchKeysRef.current.has(key);
    });
    if (!needed.length) return undefined;

    needed.forEach((st) => cityFetchKeysRef.current.add(st.toLowerCase()));

    const stateIds = needed
      .map((name) => {
        const row = fallbackAllStates.find(
          (s) => String(s.name || s).toLowerCase() === name.toLowerCase(),
        );
        return row?.id || row?._id || '';
      })
      .filter(Boolean);

    let cancelled = false;
    setLoadingCities(true);
    clientOneApi
      .geoCities({ stateIds, states: needed })
      .then((cities) => {
        if (cancelled) return;
        setCityCache((prev) => {
          const next = { ...prev };
          // Seed requested keys so empty results still count as loaded.
          for (const st of needed) {
            const key = st.toLowerCase();
            if (!next[key]) next[key] = [];
          }
          const idToStateName = new Map();
          for (const st of needed) {
            const row = fallbackAllStates.find(
              (s) => String(s.name || s).toLowerCase() === st.toLowerCase(),
            );
            const sid = row?.id || row?._id;
            if (sid) idToStateName.set(String(sid), st.toLowerCase());
          }
          for (const c of cities || []) {
            const byId = c.stateId ? idToStateName.get(String(c.stateId)) : '';
            const apiState = String(c.stateName || '').toLowerCase();
            const matched = needed.find((st) => st.toLowerCase() === apiState);
            const stKey = byId || (matched ? matched.toLowerCase() : apiState);
            if (!stKey) continue;
            if (!next[stKey]) next[stKey] = [];
            if (!next[stKey].some((existing) => existing.name === c.name)) {
              next[stKey].push({
                ...c,
                stateName: c.stateName || matched || needed.find((st) => st.toLowerCase() === stKey) || '',
              });
            }
          }
          return next;
        });
      })
      .catch(() => {
        // Allow retry on next open/change if the request failed.
        needed.forEach((st) => cityFetchKeysRef.current.delete(st.toLowerCase()));
      })
      .finally(() => {
        if (!cancelled) setLoadingCities(false);
      });

    return () => {
      cancelled = true;
      // Release in-flight keys so a dependency change (e.g. states master load) can retry.
      needed.forEach((st) => cityFetchKeysRef.current.delete(st.toLowerCase()));
    };
  }, [formOpen, statesKey, fallbackAllStates]);

  // Available cities: union of cities from selected states, scoped to parent's locations if parent restricted
  const availableCities = useMemo(() => {
    if (!form.states?.length) return [];
    const list = [];
    const seen = new Set();
    for (const st of form.states) {
      const stCities = cityCache[st.toLowerCase()] || [];
      for (const c of stCities) {
        const key = c.name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          list.push(c);
        }
      }
    }
    if (formParent?.locations?.length) {
      const allowed = new Set(formParent.locations.map((l) => l.toLowerCase()));
      return list.filter((c) => allowed.has(c.name.toLowerCase()));
    }
    return list;
  }, [form.states, cityCache, formParent]);

  // Dynamic reporting parent options based on designation
  const parentOptions = useMemo(() => {
    const des = form.designation;
    if (des === 'Zonal') return [];

    let targetTier = '';
    if (des === 'Regional') targetTier = 'Zonal';
    else if (des === 'Area') targetTier = 'Regional';
    else if (des === 'Territory') targetTier = 'Area';

    // In Edit mode, collect descendant IDs of selected user to prevent cycles
    const excludedIds = new Set();
    if (formMode === 'edit' && selected?.id) {
      excludedIds.add(selected.id);
      const queue = [selected.id];
      while (queue.length) {
        const curr = queue.shift();
        for (const m of members) {
          if (m.parentId === curr && !excludedIds.has(m.id)) {
            excludedIds.add(m.id);
            queue.push(m.id);
          }
        }
      }
    }

    return members.filter((m) => {
      if (excludedIds.has(m.id)) return false;
      const mDes = normalizeDesignation(m);
      if (mDes !== targetTier) return false;
      // In edit mode, retain current parent if previously assigned, else only active
      if (formMode === 'edit' && m.id === form.parentId) return true;
      return m.status === 'active';
    });
  }, [form.designation, formMode, selected, members, form.parentId]);

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const data = await clientOneApi.listMembers();
      setTree(Array.isArray(data.tree) ? data.tree : []);
      setMembers(Array.isArray(data.members) ? data.members : flattenTree(data.tree || []));
      setCapabilities(data.capabilities || { canManage: false });
    } catch (err) {
      setError(err?.message || 'Unable to load organization chart');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (tree.length && !selectedId) {
      setSelectedId(tree[0].id);
    }
  }, [tree, selectedId]);

  const closeFormModal = useCallback(() => {
    if (!saving) setFormOpen(false);
  }, [saving]);

  const openCreate = (overrides = {}) => {
    setFormMode('create');
    setFormError('');
    setFieldErrors({});
    setRevealedPin(null);
    const allowed = designationsActorMayWrite(capabilities);
    const initialDes = allowed.includes(overrides.designation)
      ? overrides.designation
      : (allowed[0] || 'Territory');
    setForm(emptyForm({
      designation: initialDes,
      parentId: overrides.parentId || '',
      states: overrides.states || [],
      cities: overrides.cities || [],
      ...overrides,
    }));
    setFormOpen(true);
  };

  const openImportModal = () => {
    setImportOpen(true);
    setImportFile(null);
    setImportRows([]);
    setImportResult(null);
    setImportError('');
    setCopiedAllPins(false);
  };

  const processCsvFile = (file) => {
    if (!file) return;
    setImportFile(file);
    setImportError('');
    setImportResult(null);
    readCsvFileText(file)
      .then((text) => {
        const parsed = parseCsv(text);
        if (!parsed.length) {
          setImportError('No valid data rows found in CSV file. Please use the sample template.');
          setImportRows([]);
          return;
        }
        setImportRows(parsed);
      })
      .catch((err) => {
        setImportError(err?.message || 'Failed to parse CSV file');
        setImportRows([]);
      });
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      if (!file.name.toLowerCase().endsWith('.csv')) {
        setImportError('Please upload a .csv file');
        return;
      }
      processCsvFile(file);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      processCsvFile(file);
    }
  };

  const handleImportSubmit = async () => {
    const validRows = importRows.filter((r) => r.isValid);
    if (!validRows.length) {
      setImportError('No valid rows to import');
      return;
    }
    setImporting(true);
    setImportError('');
    try {
      const payload = validRows.map((r) => ({
        fullName: r.fullName,
        mobile: r.mobile,
        designation: r.designation,
        reportingToMobile: r.reportingToMobile || undefined,
        states: r.states,
        cities: r.cities,
      }));
      const res = await clientOneApi.importMembers(payload);
      setImportResult(res);
      if (res?.created?.length) {
        await load();
      }
    } catch (err) {
      setImportError(err?.message || 'Failed to import users');
    } finally {
      setImporting(false);
    }
  };

  const copyAllPins = () => {
    if (!importResult?.created?.length) return;
    const lines = importResult.created.map(
      (m) => `${m.fullName} | ${m.mobile} | ${normalizeDesignation(m)} | PIN: ${m.pin || 'N/A'}`
    );
    const text = `TYLO ONE — Member Credentials\n\n${lines.join('\n')}`;
    copyToClipboard(text);
    setCopiedAllPins(true);
    setTimeout(() => setCopiedAllPins(false), 2000);
  };

  const openEdit = (member) => {
    setFormMode('edit');
    setFormError('');
    setFieldErrors({});
    setRevealedPin(null);
    const des = normalizeDesignation(member);
    setForm(emptyForm({
      fullName: member.fullName || '',
      mobile: member.mobile || '',
      email: member.email || '',
      password: '',
      designation: des,
      parentId: member.parentId || '',
      states: Array.isArray(member.regions) ? member.regions : [],
      cities: Array.isArray(member.locations) ? member.locations : [],
      status: member.status || 'active',
    }));
    setFormOpen(true);
  };

  // State selection handler: refreshes and validates city selections
  const onStatesChange = (newStates) => {
    const nextStates = Array.isArray(newStates) ? newStates : (newStates ? [newStates] : []);
    const validStateSet = new Set(nextStates.map((s) => s.toLowerCase()));

    // Prune cities that belonged to removed states
    const prunedCities = (form.cities || []).filter((cityName) => {
      for (const [stKey, cities] of Object.entries(cityCache)) {
        if (validStateSet.has(stKey) && cities.some((c) => c.name.toLowerCase() === cityName.toLowerCase())) {
          return true;
        }
      }
      return false;
    });

    setForm((prev) => ({
      ...prev,
      states: nextStates,
      cities: prunedCities,
    }));
  };

  // Designation selection handler
  const onDesignationChange = (newDesignation) => {
    setForm((prev) => {
      let nextParentId = prev.parentId;
      if (newDesignation === 'Zonal') {
        nextParentId = '';
      } else {
        let targetTier = '';
        if (newDesignation === 'Regional') targetTier = 'Zonal';
        else if (newDesignation === 'Area') targetTier = 'Regional';
        else if (newDesignation === 'Territory') targetTier = 'Area';

        const parent = members.find((m) => m.id === prev.parentId);
        if (!parent || normalizeDesignation(parent) !== targetTier) {
          nextParentId = '';
        }
      }
      return {
        ...prev,
        designation: newDesignation,
        parentId: nextParentId,
      };
    });
    if (fieldErrors.parentId) {
      setFieldErrors((p) => ({ ...p, parentId: '' }));
    }
  };

  // Reporting parent selection handler
  const onParentChange = (parentId) => {
    const parent = members.find((m) => m.id === parentId);
    setForm((prev) => {
      let nextStates = prev.states;
      let nextCities = prev.cities;

      if (parent?.regions?.length) {
        const allowed = new Set(parent.regions.map((r) => r.toLowerCase()));
        nextStates = prev.states.filter((st) => allowed.has(st.toLowerCase()));
      }
      if (parent?.locations?.length) {
        const allowed = new Set(parent.locations.map((l) => l.toLowerCase()));
        nextCities = prev.cities.filter((c) => allowed.has(c.toLowerCase()));
      }

      return {
        ...prev,
        parentId,
        states: nextStates,
        cities: nextCities,
      };
    });
    if (fieldErrors.parentId) {
      setFieldErrors((p) => ({ ...p, parentId: '' }));
    }
  };

  const submitForm = async (event) => {
    event?.preventDefault?.();
    setFormError('');
    const errors = {};

    const fullNameTrim = form.fullName.trim();
    if (!fullNameTrim) {
      errors.fullName = 'Full name is required';
    }

    const cleanMobile = form.mobile.replace(/\D+/g, '');
    if (!cleanMobile || cleanMobile.length < 10) {
      errors.mobile = 'Enter a valid 10-digit mobile number';
    }

    const emailTrim = String(form.email || '').trim().toLowerCase();
    if (emailTrim && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      errors.email = 'Enter a valid email address';
    }

    const passwordTrim = String(form.password || '');
    if (passwordTrim && passwordTrim.length < 8) {
      errors.password = 'Password must be at least 8 characters';
    }

    if (form.designation !== 'Zonal' && !form.parentId) {
      errors.parentId = `Select a reporting ${form.designation === 'Regional' ? 'Zonal' : form.designation === 'Area' ? 'Regional' : 'Area'} manager`;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSaving(true);
    setRevealedPin(null);
    try {
      const payload = {
        fullName: fullNameTrim,
        mobile: cleanMobile,
        email: emailTrim,
        designation: form.designation,
        level: DESIGNATION_TO_LEVEL[form.designation] || 'zonal',
        parentId: form.designation === 'Zonal' ? null : (form.parentId || null),
        regions: form.states,
        locations: form.cities,
        status: form.status || 'active',
      };
      if (passwordTrim) payload.password = passwordTrim;

      let result;
      if (formMode === 'create') {
        result = await clientOneApi.createMember(payload);
        if (result?.pin) setRevealedPin(result.pin);
      } else {
        result = await clientOneApi.updateMember(selected.id, payload);
      }
      await load();
      if (result?.id) setSelectedId(result.id);
      if (formMode === 'edit' || !result?.pin) setFormOpen(false);
    } catch (err) {
      setFormError(err?.message || 'Unable to save user');
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (status) => {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await clientOneApi.updateMember(selected.id, { status });
      await load();
    } catch (err) {
      setError(err?.message || 'Unable to update status');
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  };

  const rotatePin = async () => {
    if (!selected) return;
    setBusy(true);
    setError('');
    setRevealedPin(null);
    try {
      const result = await clientOneApi.rotateMemberPin(selected.id);
      if (result?.pin) setRevealedPin(result.pin);
      await load();
    } catch (err) {
      setError(err?.message || 'Unable to rotate PIN');
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  };

  const runConfirm = async () => {
    if (!confirmAction || !selected) return;
    if (confirmAction === 'deactivate') await setStatus('inactive');
    else if (confirmAction === 'activate') await setStatus('active');
    else if (confirmAction === 'rotate') await rotatePin();
  };

  const copyToClipboard = (text, fieldName) => {
    if (!text) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        if (fieldName === 'pin') {
          setCopiedPin(true);
          setTimeout(() => setCopiedPin(false), 2000);
        } else {
          setCopiedField(fieldName);
          setTimeout(() => setCopiedField(null), 2000);
        }
      }).catch(() => {});
    }
  };

  const filteredTree = useMemo(() => {
    if (!searchQuery.trim() && levelFilter === 'all') return tree;
    const q = searchQuery.trim().toLowerCase();

    function filterNode(node) {
      const des = normalizeDesignation(node);
      const matchSearch = !q
        || node.fullName?.toLowerCase().includes(q)
        || node.mobile?.includes(q)
        || des.toLowerCase().includes(q)
        || (node.regions || []).some((r) => r.toLowerCase().includes(q))
        || (node.locations || []).some((l) => l.toLowerCase().includes(q));

      const matchLevel = levelFilter === 'all' || des === levelFilter;

      const filteredChildren = (node.children || [])
        .map(filterNode)
        .filter(Boolean);

      if ((matchSearch && matchLevel) || filteredChildren.length > 0) {
        return {
          ...node,
          children: filteredChildren,
        };
      }
      return null;
    }

    return tree.map(filterNode).filter(Boolean);
  }, [tree, searchQuery, levelFilter]);

  const stats = useMemo(() => {
    const zonal = members.filter((m) => normalizeDesignation(m) === 'Zonal').length;
    const regional = members.filter((m) => normalizeDesignation(m) === 'Regional').length;
    const area = members.filter((m) => normalizeDesignation(m) === 'Area').length;
    const territory = members.filter((m) => normalizeDesignation(m) === 'Territory').length;
    const active = members.filter((m) => m.status === 'active').length;
    const inactive = members.filter((m) => m.status === 'inactive').length;
    return { zonal, regional, area, territory, active, inactive };
  }, [members]);

  const selectedDes = selected ? normalizeDesignation(selected) : 'Zonal';
  const selectedParent = selected?.parentId ? members.find((m) => m.id === selected.parentId) : null;

  return (
    <section className="client-one-section-wrap c1-user-base-section">
      <div className="c1-page-head c1-page-head--with-actions c1-user-base-head">
        <div className="c1-page-head__title-block c1-user-base-head__title">
          <h2 className="c1-page-head__title">User Base</h2>
          <p className="c1-page-head__subtitle meta-text">
            {userBaseView === 'visibility'
              ? 'Visibility Matrix · modules each hierarchy level can open'
              : 'Organogram · Zonal → Regional → Area → Territory'}
          </p>
        </div>

        {capabilities.canManage && userBaseView === 'organogram' ? (
          <div className="c1-page-head__actions c1-user-base-head__actions">
            <Button
              type="button"
              size="compact"
              icon={<Upload size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={openImportModal}
            >
              Import
            </Button>
            <Button
              type="button"
              size="compact"
              icon={<Plus size={14} strokeWidth={1.75} aria-hidden="true" />}
              onClick={() => openCreate()}
            >
              Add user
            </Button>
          </div>
        ) : null}
      </div>

      <div className="client-one-subnav c1-user-base-subnav" role="tablist" aria-label="User Base sections">
        <button
          type="button"
          role="tab"
          aria-selected={userBaseView === 'organogram'}
          className={`client-one-subnav__tab${userBaseView === 'organogram' ? ' is-active' : ''}`}
          onClick={() => setUserBaseView('organogram')}
        >
          Organogram
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={userBaseView === 'visibility'}
          className={`client-one-subnav__tab${userBaseView === 'visibility' ? ' is-active' : ''}`}
          onClick={() => setUserBaseView('visibility')}
        >
          Visibility Matrix
        </button>
      </div>

      {userBaseView === 'visibility' ? <ClientOneVisibilityMatrix /> : null}

      {userBaseView === 'organogram' ? (
      <>
      <div className="c1-org-kpis" role="region" aria-label="Hierarchy overview metrics">
        <div className="c1-org-kpi">
          <div className="c1-org-kpi__icon c1-org-kpi__icon--zonal" aria-hidden="true">
            <Building2 size={16} />
          </div>
          <div className="c1-org-kpi__body">
            <span className="c1-org-kpi__label">Zonal</span>
            <strong className="c1-org-kpi__value">{stats.zonal}</strong>
          </div>
        </div>

        <div className="c1-org-kpi">
          <div className="c1-org-kpi__icon c1-org-kpi__icon--regional" aria-hidden="true">
            <FolderTree size={16} />
          </div>
          <div className="c1-org-kpi__body">
            <span className="c1-org-kpi__label">Regional</span>
            <strong className="c1-org-kpi__value">{stats.regional}</strong>
          </div>
        </div>

        <div className="c1-org-kpi">
          <div className="c1-org-kpi__icon c1-org-kpi__icon--area" aria-hidden="true">
            <MapPin size={16} />
          </div>
          <div className="c1-org-kpi__body">
            <span className="c1-org-kpi__label">Area</span>
            <strong className="c1-org-kpi__value">{stats.area}</strong>
          </div>
        </div>

        <div className="c1-org-kpi">
          <div className="c1-org-kpi__icon c1-org-kpi__icon--territory" aria-hidden="true">
            <MapPin size={16} />
          </div>
          <div className="c1-org-kpi__body">
            <span className="c1-org-kpi__label">Territory</span>
            <strong className="c1-org-kpi__value">{stats.territory}</strong>
          </div>
        </div>

        <div className="c1-org-kpi">
          <div className="c1-org-kpi__icon c1-org-kpi__icon--active" aria-hidden="true">
            <ShieldCheck size={16} />
          </div>
          <div className="c1-org-kpi__body">
            <span className="c1-org-kpi__label">Active</span>
            <strong className="c1-org-kpi__value">{stats.active}</strong>
          </div>
        </div>

        <div className="c1-org-kpi">
          <div className="c1-org-kpi__icon c1-org-kpi__icon--inactive" aria-hidden="true">
            <UserX size={16} />
          </div>
          <div className="c1-org-kpi__body">
            <span className="c1-org-kpi__label">Inactive</span>
            <strong className="c1-org-kpi__value">{stats.inactive}</strong>
          </div>
        </div>
      </div>

      <div className="c1-org-toolbar" role="search" aria-label="Search and filter users">
        <div className={`c1-org-toolbar__search${searchQuery ? ' has-clear' : ''}`}>
          <MasterSearchField
            className="c1-org-master-search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, mobile, designation, state, or city…"
            aria-label="Search users"
          />
          {searchQuery ? (
            <button
              type="button"
              className="c1-org-toolbar__clear"
              onClick={() => setSearchQuery('')}
              title="Clear search"
              aria-label="Clear search"
            >
              <X size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="c1-org-toolbar__filters">
          <select
            className="tylo-select c1-org-filter-select"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            aria-label="Filter by designation"
          >
            <option value="all">All designations</option>
            <option value="Zonal">Zonal</option>
            <option value="Regional">Regional</option>
            <option value="Area">Area</option>
            <option value="Territory">Territory</option>
          </select>
        </div>
      </div>

      {error ? <p className="error-text" role="alert">{error}</p> : null}

      {revealedPin && !formOpen ? (
        <div className="c1-org-pin-banner" role="status">
          <div className="c1-org-pin-banner__content">
            <div className="c1-org-pin-banner__badge">
              <KeyRound size={14} aria-hidden="true" />
              <span>SECURE ACCESS PIN</span>
            </div>
            <p className="c1-org-pin-banner__text">
              Generated PIN (shown once):
              {' '}
              <strong className="c1-org-pin-value">{revealedPin}</strong>
            </p>
            <p className="meta-text c1-org-pin-banner__hint">
              Share this 6-digit PIN securely with the member. It will not be shown again.
            </p>
          </div>
          <div className="c1-org-pin-banner__actions">
            <Button
              type="button"
              variant="secondary"
              size="compact"
              onClick={() => copyToClipboard(revealedPin, 'pin')}
            >
              {copiedPin ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              {copiedPin ? 'Copied' : 'Copy PIN'}
            </Button>
            <Button type="button" size="compact" onClick={() => setRevealedPin(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}

      <div className="c1-org-layout">
        <div className="c1-org-tree-panel" role="region" aria-label="Organization hierarchy tree">
          <div className="c1-org-panel-head">
            <div className="c1-org-panel-head__left">
              <FolderTree size={14} className="c1-org-panel-head__icon" aria-hidden="true" />
              <h3 className="c1-org-panel-head__title">Hierarchy Tree</h3>
            </div>
            <span className="c1-org-panel-head__badge">
              {filteredTree.length} root {filteredTree.length === 1 ? 'branch' : 'branches'}
            </span>
          </div>

          <div className="c1-org-tree-scroll">
            {busy && !tree.length ? (
              <div className="c1-org-empty-state c1-org-empty-state--compact">
                <p className="c1-org-empty-state__subtitle">Loading organogram…</p>
              </div>
            ) : filteredTree.length ? (
              <ul className="c1-org-tree" role="tree">
                {filteredTree.map((root) => (
                  <MemberNode
                    key={root.id}
                    node={root}
                    depth={0}
                    selectedId={selectedId}
                    onSelect={(n) => setSelectedId(n.id)}
                  />
                ))}
              </ul>
            ) : (
              <div className="c1-org-empty-state">
                <span className="c1-org-empty-state__icon" aria-hidden="true">
                  <UserRound size={22} />
                </span>
                <p className="c1-org-empty-state__title">
                  {searchQuery || levelFilter !== 'all'
                    ? 'No matching members'
                    : 'No users yet'}
                </p>
                <p className="c1-org-empty-state__subtitle">
                  {searchQuery || levelFilter !== 'all'
                    ? 'Try a different search or designation filter.'
                    : 'Add a Zonal user to start the organogram.'}
                </p>
                {designationsActorMayWrite(capabilities).length > 0 && !searchQuery && levelFilter === 'all' ? (
                  <Button
                    type="button"
                    size="compact"
                    icon={<Plus size={14} strokeWidth={1.75} aria-hidden="true" />}
                    onClick={() => openCreate()}
                  >
                    Add first user
                  </Button>
                ) : null}
              </div>
            )}
          </div>
        </div>

        <aside className="c1-org-detail-panel" aria-label="Selected user details">
          {!selected ? (
            <div className="c1-org-empty-state c1-org-empty-state--compact">
              <span className="c1-org-empty-state__icon" aria-hidden="true">
                <UserRound size={22} />
              </span>
              <p className="c1-org-empty-state__title">Select a user</p>
              <p className="c1-org-empty-state__subtitle">
                View profile details and management actions here.
              </p>
            </div>
          ) : (
            <div className="c1-org-detail-content">
              <div className="c1-org-detail__hero">
                <div className="c1-org-detail__hero-text">
                  <div className="c1-org-detail__hero-title-row">
                    <h3>{selected.fullName}</h3>
                  </div>
                  <div className="c1-org-detail__hero-badges">
                    <span className={`c1-level-tag c1-level-tag--${selectedDes.toLowerCase()}`}>
                      {selectedDes}
                    </span>
                    <span className={`c1-org-status c1-org-status--${selected.status}`}>
                      <span
                        className={`c1-status-dot c1-status-dot--${selected.status}`}
                        aria-hidden="true"
                      />
                      {selected.status === 'active' ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
                {actorMayWriteDesignation(capabilities, selectedDes) ? (
                  <div className="c1-org-detail__hero-actions">
                    <div className="c1-org-detail__menu" ref={memberMenuRef}>
                      <Button
                        type="button"
                        variant="secondary"
                        size="compact"
                        className="c1-org-detail__menu-btn"
                        aria-label="User actions"
                        aria-haspopup="menu"
                        aria-expanded={memberMenuOpen}
                        icon={<MoreHorizontal size={16} strokeWidth={1.75} aria-hidden="true" />}
                        onClick={() => setMemberMenuOpen((open) => !open)}
                      />
                      {memberMenuOpen ? (
                        <div className="c1-org-detail__menu-panel" role="menu" aria-label="User actions">
                          <button
                            type="button"
                            role="menuitem"
                            className="c1-org-detail__menu-item"
                            onClick={() => { setMemberMenuOpen(false); openEdit(selected); }}
                          >
                            Edit
                          </button>
                          {selected.status === 'active' ? (
                            <button
                              type="button"
                              role="menuitem"
                              className="c1-org-detail__menu-item c1-org-detail__menu-item--danger"
                              onClick={() => { setMemberMenuOpen(false); setConfirmAction('deactivate'); }}
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              role="menuitem"
                              className="c1-org-detail__menu-item"
                              onClick={() => { setMemberMenuOpen(false); setConfirmAction('activate'); }}
                            >
                              Activate
                            </button>
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            className="c1-org-detail__menu-item"
                            onClick={() => { setMemberMenuOpen(false); setConfirmAction('rotate'); }}
                          >
                            Rotate PIN
                          </button>
                        </div>
                      ) : null}
                    </div>

                    {selectedDes === 'Zonal' && actorMayWriteDesignation(capabilities, 'Regional') ? (
                      <Button
                        type="button"
                        size="compact"
                        icon={<Plus size={14} strokeWidth={1.75} aria-hidden="true" />}
                        onClick={() => openCreate({
                          designation: 'Regional',
                          parentId: selected.id,
                          states: selected.regions,
                        })}
                      >
                        Add Regional
                      </Button>
                    ) : null}

                    {selectedDes === 'Regional' && actorMayWriteDesignation(capabilities, 'Area') ? (
                      <Button
                        type="button"
                        size="compact"
                        icon={<Plus size={14} strokeWidth={1.75} aria-hidden="true" />}
                        onClick={() => openCreate({
                          designation: 'Area',
                          parentId: selected.id,
                          states: selected.regions,
                          cities: selected.locations,
                        })}
                      >
                        Add Area
                      </Button>
                    ) : null}

                    {selectedDes === 'Area' && actorMayWriteDesignation(capabilities, 'Territory') ? (
                      <Button
                        type="button"
                        size="compact"
                        icon={<Plus size={14} strokeWidth={1.75} aria-hidden="true" />}
                        onClick={() => openCreate({
                          designation: 'Territory',
                          parentId: selected.id,
                          states: selected.regions,
                          cities: selected.locations,
                        })}
                      >
                        Add Territory
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="c1-org-detail__section">
                <h4 className="c1-org-detail__section-title">
                  <UserRound size={13} aria-hidden="true" />
                  Profile & Contact
                </h4>
                <dl className="c1-org-detail__grid">
                  <div className="c1-org-detail__tile c1-org-detail__tile--name">
                    <dt>Full Name</dt>
                    <dd><strong>{selected.fullName}</strong></dd>
                  </div>
                  <div className="c1-org-detail__tile c1-org-detail__tile--role">
                    <dt>Designation</dt>
                    <dd>{selectedDes}</dd>
                  </div>
                  <div className="c1-org-detail__tile c1-org-detail__tile--mobile">
                    <dt>Mobile Number</dt>
                    <dd>
                      <a href={`tel:${selected.mobile}`} className="c1-org-detail__link">
                        <Phone size={12} aria-hidden="true" />
                        {selected.mobile}
                      </a>
                    </dd>
                  </div>
                  <div className="c1-org-detail__tile c1-org-detail__tile--manager">
                    <dt>Reporting Manager</dt>
                    <dd>
                      {selectedParent ? (
                        <button
                          type="button"
                          className="c1-org-parent-link"
                          onClick={() => setSelectedId(selectedParent.id)}
                          title="Click to jump to manager in organogram"
                        >
                          {selectedParent.fullName}
                          <span className="c1-org-parent-link__sub">
                            ({normalizeDesignation(selectedParent)})
                          </span>
                        </button>
                      ) : (
                        <span className="meta-text">—</span>
                      )}
                    </dd>
                  </div>
                  <div className="c1-org-detail__tile c1-org-detail__tile--full c1-org-detail__tile--states">
                    <dt>
                      <MapPin size={12} aria-hidden="true" />
                      Assigned States
                    </dt>
                    <dd>
                      {selected.regions?.length ? (
                        <div className="c1-org-chips">
                          {selected.regions.map((reg) => (
                            <span key={reg} className="c1-org-chip">{reg}</span>
                          ))}
                        </div>
                      ) : (
                        <span className="meta-text">—</span>
                      )}
                    </dd>
                  </div>
                  <div className="c1-org-detail__tile c1-org-detail__tile--full c1-org-detail__tile--cities">
                    <dt>
                      <MapPin size={12} aria-hidden="true" />
                      Assigned Cities
                    </dt>
                    <dd>
                      {selected.locations?.length ? (
                        <div className="c1-org-chips">
                          {selected.locations.map((loc) => (
                            <span key={loc} className="c1-org-chip c1-org-chip--branch">{loc}</span>
                          ))}
                        </div>
                      ) : (
                        <span className="meta-text">—</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}
        </aside>
      </div>
      </>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction === 'rotate'
            ? 'Rotate PIN?'
            : confirmAction === 'deactivate'
              ? 'Deactivate user?'
              : 'Activate user?'
        }
        message={
          confirmAction === 'rotate'
            ? `Generate a new secure PIN for ${selected?.fullName || 'this user'}? The previous PIN stops working immediately.`
            : confirmAction === 'deactivate'
              ? `${selected?.fullName || 'This user'} will no longer be able to sign in with their member PIN.`
              : `${selected?.fullName || 'This user'} will regain access with their member PIN.`
        }
        confirmLabel={
          confirmAction === 'rotate'
            ? 'Rotate PIN'
            : confirmAction === 'deactivate'
              ? 'Deactivate'
              : 'Activate'
        }
        confirmVariant={confirmAction === 'activate' ? 'primary' : 'danger'}
        loading={busy}
        onCancel={() => { if (!busy) setConfirmAction(null); }}
        onConfirm={runConfirm}
      />

      <ModalShell
        open={formOpen}
        onClose={closeFormModal}
        title={formMode === 'create' ? 'Add user' : 'Edit user'}
        panelClassName="modal-card c1-org-form-modal"
      >
        <form className="c1-org-form" onSubmit={submitForm} noValidate>
          {formError ? <p className="error-text" role="alert">{formError}</p> : null}
          {revealedPin && formMode === 'create' ? (
            <div className="c1-org-pin-banner" role="status">
              <div className="c1-org-pin-banner__content">
                <div className="c1-org-pin-banner__badge">
                  <KeyRound size={14} aria-hidden="true" />
                  <span>SECURE ACCESS PIN</span>
                </div>
                <p className="c1-org-pin-banner__text">
                  Generated PIN (shown once):
                  {' '}
                  <strong className="c1-org-pin-value">{revealedPin}</strong>
                </p>
                <p className="meta-text c1-org-pin-banner__hint">
                  Share this 6-digit PIN securely with the member. It will not be shown again.
                </p>
              </div>
              <div className="c1-org-pin-banner__actions">
                <Button
                  type="button"
                  variant="secondary"
                  size="compact"
                  onClick={() => copyToClipboard(revealedPin, 'pin')}
                >
                  {copiedPin ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                  {copiedPin ? 'Copied' : 'Copy PIN'}
                </Button>
                <Button
                  type="button"
                  size="compact"
                  onClick={() => { setFormOpen(false); setRevealedPin(null); }}
                >
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="c1-org-form__grid">
                {/* ROW 1: Full Name | Mobile Number — use div wrappers (not <label>) so
                    nested Input / react-select controls do not steal focus on re-render. */}
                <div className="field">
                  <span className="field__label" id="c1-ub-fullname-label">
                    Full Name <span className="req-star" aria-hidden="true">*</span>
                  </span>
                  <Input
                    required
                    name="fullName"
                    className="field-input"
                    containerClassName="c1-org-form__input-wrap"
                    placeholder="e.g. Rahul Sharma"
                    value={form.fullName}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, fullName: e.target.value }));
                      if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: '' }));
                    }}
                    aria-labelledby="c1-ub-fullname-label"
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    autoComplete="name"
                  />
                  {fieldErrors.fullName ? <span className="c1-field-error">{fieldErrors.fullName}</span> : null}
                </div>

                <div className="field">
                  <span className="field__label" id="c1-ub-mobile-label">
                    Mobile Number <span className="req-star" aria-hidden="true">*</span>
                  </span>
                  <Input
                    required
                    name="mobile"
                    type="tel"
                    inputMode="numeric"
                    className="field-input"
                    containerClassName="c1-org-form__input-wrap"
                    placeholder="10-digit mobile number"
                    maxLength={10}
                    value={form.mobile}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D+/g, '').slice(0, 10);
                      setForm((p) => ({ ...p, mobile: val }));
                      if (fieldErrors.mobile) setFieldErrors((p) => ({ ...p, mobile: '' }));
                    }}
                    aria-labelledby="c1-ub-mobile-label"
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.mobile)}
                    autoComplete="tel"
                  />
                  {fieldErrors.mobile ? <span className="c1-field-error">{fieldErrors.mobile}</span> : null}
                </div>

                <div className="field">
                  <span className="field__label" id="c1-ub-email-label">Email</span>
                  <Input
                    name="email"
                    type="email"
                    className="field-input"
                    containerClassName="c1-org-form__input-wrap"
                    placeholder="name@company.com"
                    value={form.email}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, email: e.target.value }));
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                    }}
                    aria-labelledby="c1-ub-email-label"
                    aria-invalid={Boolean(fieldErrors.email)}
                    autoComplete="email"
                  />
                  {fieldErrors.email ? <span className="c1-field-error">{fieldErrors.email}</span> : null}
                </div>

                <div className="field">
                  <span className="field__label" id="c1-ub-password-label">
                    Password
                  </span>
                  <Input
                    name="password"
                    type="password"
                    className="field-input"
                    containerClassName="c1-org-form__input-wrap"
                    placeholder={formMode === 'edit' ? 'Leave blank to keep current' : 'At least 8 characters'}
                    value={form.password}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, password: e.target.value }));
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
                    }}
                    aria-labelledby="c1-ub-password-label"
                    aria-invalid={Boolean(fieldErrors.password)}
                    autoComplete="new-password"
                  />
                  {fieldErrors.password ? <span className="c1-field-error">{fieldErrors.password}</span> : null}
                </div>

                {/* ROW 3: Designation | Reporting To — native tylo-select only
                    (do not add adaptive-select class; it strips native chevron chrome). */}
                <div className="field">
                  <span className="field__label" id="c1-ub-designation-label">
                    Designation <span className="req-star" aria-hidden="true">*</span>
                  </span>
                  <select
                    className="tylo-select"
                    value={form.designation}
                    onChange={(e) => onDesignationChange(e.target.value)}
                    aria-label="Designation"
                    aria-labelledby="c1-ub-designation-label"
                    aria-required="true"
                  >
                    {designationsActorMayWrite(capabilities).map((des) => (
                      <option key={des} value={des}>{des}</option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <span className="field__label" id="c1-ub-reporting-label">
                    Reporting To {form.designation !== 'Zonal' ? <span className="req-star" aria-hidden="true">*</span> : null}
                  </span>
                  {form.designation === 'Zonal' ? (
                    <select
                      className="tylo-select"
                      disabled
                      value=""
                      aria-label="Reporting To"
                      aria-labelledby="c1-ub-reporting-label"
                    >
                      <option value="">Not required for Zonal</option>
                    </select>
                  ) : (
                    <>
                      <select
                        className={`tylo-select${fieldErrors.parentId ? ' is-invalid' : ''}`}
                        value={form.parentId}
                        onChange={(e) => onParentChange(e.target.value)}
                        aria-label="Reporting To"
                        aria-labelledby="c1-ub-reporting-label"
                        aria-required="true"
                      >
                        <option value="">
                          {parentOptions.length
                            ? `Select ${form.designation === 'Regional' ? 'Zonal' : form.designation === 'Area' ? 'Regional' : 'Area'} user`
                            : 'No active parent users available'}
                        </option>
                        {parentOptions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.fullName}{p.regions?.length ? ` (${p.regions.join(', ')})` : ''}
                          </option>
                        ))}
                      </select>
                      {fieldErrors.parentId ? <span className="c1-field-error">{fieldErrors.parentId}</span> : null}
                    </>
                  )}
                </div>

                {/* ROW 4: State | City */}
                <div className="field">
                  <span className="field__label" id="c1-ub-states-label">State</span>
                  <AdaptiveSelect
                    multiple
                    className="c1-org-form__geo-select"
                    name="states"
                    placeholder={availableStates.length ? 'Select state(s)' : 'Loading states…'}
                    value={form.states}
                    onChange={(e) => onStatesChange(e.target.value)}
                    aria-label="State"
                    aria-labelledby="c1-ub-states-label"
                  >
                    {availableStates.map((st) => (
                      <option key={st.name || st} value={st.name || st}>
                        {st.name || st}
                      </option>
                    ))}
                  </AdaptiveSelect>
                </div>

                <div className="field">
                  <span className="field__label" id="c1-ub-cities-label">City</span>
                  <AdaptiveSelect
                    multiple
                    className="c1-org-form__geo-select"
                    name="cities"
                    placeholder={
                      !form.states.length
                        ? 'Select state first'
                        : loadingCities
                          ? 'Loading cities…'
                          : availableCities.length
                            ? 'Select city/cities'
                            : 'No cities found'
                    }
                    disabled={!form.states.length}
                    value={form.cities}
                    onChange={(e) => setForm((p) => ({
                      ...p,
                      cities: Array.isArray(e.target.value) ? e.target.value : [],
                    }))}
                    aria-label="City"
                    aria-labelledby="c1-ub-cities-label"
                  >
                    {availableCities.map((ct) => (
                      <option key={`${ct.stateName || ''}-${ct.name || ct}`} value={ct.name || ct}>
                        {ct.name || ct}
                        {form.states.length > 1 && ct.stateName ? ` (${ct.stateName})` : ''}
                      </option>
                    ))}
                  </AdaptiveSelect>
                </div>

              </div>

              {formMode === 'create' ? (
                <p className="c1-org-form__note" role="note">
                  A secure 6-digit PIN is generated automatically and shown once after save.
                </p>
              ) : null}

              <div className="c1-org-form__footer">
                <Button type="button" variant="secondary" disabled={saving} onClick={() => setFormOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : formMode === 'create' ? 'Save User' : 'Save Changes'}
                </Button>
              </div>
            </>
          )}
        </form>
      </ModalShell>

      {/* Bulk Import Users Modal */}
      <ModalShell
        open={importOpen}
        onClose={() => {
          if (!importing) {
            setImportOpen(false);
            setImportResult(null);
          }
        }}
        title="Import Users"
        panelClassName="modal-card c1-org-import-modal"
      >
        <div className="c1-import-body">
          {importResult ? (
            <div className="c1-import-summary" role="status">
              <div
                className={`c1-import-banner ${
                  importResult.errors?.length ? 'c1-import-banner--partial' : 'c1-import-banner--success'
                }`}
              >
                {importResult.errors?.length ? (
                  <AlertCircle size={22} className="c1-import-banner__icon" aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={22} className="c1-import-banner__icon" aria-hidden="true" />
                )}
                <div className="c1-import-banner__text">
                  <h4>
                    {importResult.created?.length
                      ? `Imported ${importResult.created.length} ${importResult.created.length === 1 ? 'user' : 'users'} successfully`
                      : 'Import completed with warnings'}
                  </h4>
                  <p>
                    {importResult.created?.length
                      ? 'Secure 6-digit access PINs have been generated below. Copy or record them before closing.'
                      : 'No new users could be created. Review the error details below.'}
                  </p>
                </div>
              </div>

              {importResult.errors?.length ? (
                <div className="c1-import-errors-box" role="alert">
                  <h5>Failed Rows ({importResult.errors.length})</h5>
                  <ul className="c1-import-errors-list">
                    {importResult.errors.map((err, idx) => (
                      <li key={idx}>
                        <strong>Row {err.row || idx + 1} ({err.name || 'Unknown'}):</strong> {err.error}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {importResult.created?.length ? (
                <div className="c1-import-credentials-box">
                  <div className="c1-import-credentials-head">
                    <h5 className="c1-import-credentials-title">
                      Generated Member Credentials ({importResult.created.length})
                    </h5>
                    <Button
                      type="button"
                      variant="secondary"
                      size="compact"
                      onClick={copyAllPins}
                    >
                      {copiedAllPins ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                      {copiedAllPins ? 'Copied all' : 'Copy All Credentials'}
                    </Button>
                  </div>
                  <div className="c1-import-preview-box">
                    <table className="c1-import-table" aria-label="Created credentials">
                      <thead>
                        <tr>
                          <th>Full Name</th>
                          <th>Mobile</th>
                          <th>Designation</th>
                          <th>Access PIN</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {importResult.created.map((item) => (
                          <tr key={item.id || item.mobile}>
                            <td><strong>{item.fullName}</strong></td>
                            <td>{item.mobile}</td>
                            <td>
                              <span className={`c1-level-tag c1-level-tag--${normalizeDesignation(item).toLowerCase()}`}>
                                {normalizeDesignation(item)}
                              </span>
                            </td>
                            <td>
                              <span className="c1-import-pin-pill">{item.pin || '—'}</span>
                            </td>
                            <td>
                              {item.pin ? (
                                <button
                                  type="button"
                                  className="c1-copy-btn"
                                  onClick={() => copyToClipboard(item.pin, `pin-${item.mobile}`)}
                                  title="Copy PIN"
                                  aria-label={`Copy PIN for ${item.fullName}`}
                                >
                                  {copiedField === `pin-${item.mobile}` ? (
                                    <Check size={13} aria-hidden="true" />
                                  ) : (
                                    <Copy size={13} aria-hidden="true" />
                                  )}
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              <div className="c1-org-form__footer">
                <Button
                  type="button"
                  size="compact"
                  onClick={() => {
                    setImportOpen(false);
                    setImportResult(null);
                  }}
                >
                  Done & Refresh Organogram
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="c1-import-toolbar">
                <div className="c1-import-toolbar__info">
                  <span className="c1-import-toolbar__title">CSV File Import</span>
                  <span className="c1-import-toolbar__hint">
                    Required headers: fullName, mobile, designation, reportingToMobile, state, city
                  </span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="compact"
                  icon={<Download size={14} strokeWidth={1.75} aria-hidden="true" />}
                  onClick={() => clientOneApi.downloadMemberImportSample()}
                >
                  Download Sample CSV
                </Button>
              </div>

              {!importFile ? (
                <div
                  className={`c1-import-dropzone${isDragOver ? ' is-drag-over' : ''}`}
                  onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => document.getElementById('c1-import-file-input')?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      document.getElementById('c1-import-file-input')?.click();
                    }
                  }}
                  aria-label="Upload CSV file"
                >
                  <input
                    id="c1-import-file-input"
                    type="file"
                    accept=".csv,text/csv"
                    style={{ display: 'none' }}
                    onChange={handleFileChange}
                  />
                  <div className="c1-import-dropzone__icon">
                    <Upload size={20} aria-hidden="true" />
                  </div>
                  <p className="c1-import-dropzone__text">
                    Drag and drop your CSV file here, or <span className="c1-link-text">browse</span>
                  </p>
                  <p className="c1-import-dropzone__hint">Supports .csv files up to 5 MB</p>
                </div>
              ) : (
                <div className="c1-import-file-selected">
                  <div className="c1-import-file-selected__info">
                    <FileSpreadsheet size={20} className="c1-import-file-selected__icon" aria-hidden="true" />
                    <div>
                      <strong className="c1-import-file-selected__name">{importFile.name}</strong>
                      <span className="meta-text"> · {(importFile.size / 1024).toFixed(1)} KB</span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="compact"
                    onClick={() => {
                      setImportFile(null);
                      setImportRows([]);
                      setImportError('');
                    }}
                  >
                    Change File
                  </Button>
                </div>
              )}

              {importError ? (
                <p className="error-text" role="alert">{importError}</p>
              ) : null}

              {importRows.length ? (
                <>
                  <div className="c1-import-credentials-head">
                    <h5 className="c1-import-credentials-title">
                      Data Validation Preview ({importRows.filter((r) => r.isValid).length} of {importRows.length} valid)
                    </h5>
                  </div>
                  <div className="c1-import-preview-box">
                    <table className="c1-import-table" aria-label="CSV data preview">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Full Name</th>
                          <th>Mobile</th>
                          <th>Designation</th>
                          <th>Reports To (Mobile)</th>
                          <th>State(s)</th>
                          <th>City/Cities</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {importRows.map((r, i) => (
                          <tr key={i} className={r.isValid ? '' : 'has-error'}>
                            <td>{r._rowIndex || i + 1}</td>
                            <td><strong>{r.fullName || '—'}</strong></td>
                            <td>{r.mobile || '—'}</td>
                            <td>
                              <span className={`c1-level-tag c1-level-tag--${(r.designation || 'zonal').toLowerCase()}`}>
                                {r.designation || '—'}
                              </span>
                            </td>
                            <td>{r.reportingToMobile || '—'}</td>
                            <td>{r.states || '—'}</td>
                            <td>{r.cities || '—'}</td>
                            <td>
                              {r.isValid ? (
                                <span className="c1-import-badge c1-import-badge--valid">Valid</span>
                              ) : (
                                <span className="c1-import-badge c1-import-badge--error" title={r.error}>
                                  {r.error}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}

              <div className="c1-org-form__footer">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={importing}
                  onClick={() => setImportOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={importing || !importRows.filter((r) => r.isValid).length}
                  onClick={handleImportSubmit}
                >
                  {importing
                    ? 'Importing…'
                    : `Import ${importRows.filter((r) => r.isValid).length} ${
                        importRows.filter((r) => r.isValid).length === 1 ? 'User' : 'Users'
                      }`}
                </Button>
              </div>
            </>
          )}
        </div>
      </ModalShell>
    </section>
  );
}
