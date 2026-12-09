import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Calendar,
  Check,
  ChevronDown,
  FileInput,
  FileOutput,
  Activity,
  LayoutDashboard,
  Link2,
  LogOut,
  Pencil,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import EngineeredBy from '../../components/EngineeredBy.jsx';
import Button from '../../components/ui/Button.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import DeleteConfirmDialog from '../../components/ui/DeleteConfirmDialog.jsx';
import Input from '../../components/ui/Input.jsx';
import ModalShell from '../../components/ui/ModalShell.jsx';
import { apiUrl } from '../../shared/config.js';
import { clientOneApi, setClientOneApiMode } from './clientOneApi.js';
import {
  ClientOneDashboardCharts,
  ClientOneHeroKpis,
} from './ClientOneDashboardCharts.jsx';
import ClientOneDrillDownView from './ClientOneDrillDownView.jsx';
import ClientOneClinicInsights from './ClientOneClinicInsights.jsx';
import ClientOneDeviceBooking from './ClientOneDeviceBooking.jsx';
import ClientOneUserBase from './ClientOneUserBase.jsx';
import {
  DEFAULT_FEATURES,
  LEGACY_TAB_TO_CAMPS,
  canExportCamps,
  canViewCampsRegister,
  defaultCampsHubTab,
  visibleCampsHubTabs,
  visibleNav,
} from './clientOneNav.js';
import { clearClientOneSession, readClientOneSession, setClientOneSession } from './clientOneSession.js';
import './clientOne.css';

const NAV_ICONS = {
  dashboard: LayoutDashboard,
  camps: Calendar,
  invoices: FileInput,
  'request-link': Users,
  'purchase-orders': FileOutput,
};

function ymd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function defaultRange() {
  const to = new Date();
  const from = new Date(to.getFullYear(), to.getMonth(), 1);
  return { from: ymd(from), to: ymd(to) };
}

function monthRange(anchor = new Date()) {
  const from = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const to = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  return { from: ymd(from), to: ymd(to), anchor };
}

function formatStatus(value) {
  const raw = String(value || '').replace(/_/g, ' ').trim();
  if (!raw) return '—';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

const COMPACT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Display format for Client One date controls: 01-Nov-26 */
function formatCompactDate(ymdStr) {
  const raw = String(ymdStr || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return '—';
  const d = new Date(`${raw}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '—';
  return `${String(d.getDate()).padStart(2, '0')}-${COMPACT_MONTHS[d.getMonth()]}-${String(d.getFullYear()).slice(-2)}`;
}

function dayOrdinal(day) {
  const n = Number(day);
  if (!Number.isFinite(n)) return String(day || '');
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  if (n % 10 === 1) return `${n}st`;
  if (n % 10 === 2) return `${n}nd`;
  if (n % 10 === 3) return `${n}rd`;
  return `${n}th`;
}

/** Camp register date: 4th Dec 2026 */
export function formatCampRegisterDate(ymdStr) {
  const raw = String(ymdStr || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return '—';
  const d = new Date(`${raw}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '—';
  return `${dayOrdinal(d.getDate())} ${COMPACT_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function formatUploadTimestamp(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const datePart = `${String(d.getDate()).padStart(2, '0')}-${COMPACT_MONTHS[d.getMonth()]}-${String(d.getFullYear()).slice(-2)}`;
  const timePart = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${datePart} ${timePart}`;
}

/**
 * Camp Register status = execution outcome for clients:
 * Planned | Executed | Cancelled (Tylo or Client cancellations both show Cancelled).
 */
export function formatCampRegisterStatus(row = {}) {
  const hero = String(row.analytics?.hero || '').trim();
  if (hero === 'Executed' || hero === 'Cancelled' || hero === 'Planned') return hero;

  const status = String(row.status || '').toLowerCase().replace(/[\s-]+/g, '_');
  const execution = String(row.executionStatus || row.effectiveExecutionStatus || '').toLowerCase();
  const cancelBy = String(row.cancellationBy || row.cancelledBy || '').toLowerCase();

  if (
    status === 'cancelled'
    || status === 'rejected'
    || status === 'refused'
    || execution.includes('cancel')
    || execution.includes('refus')
    || cancelBy.includes('client')
    || cancelBy.includes('tylo')
    || cancelBy.includes('brand')
  ) {
    return 'Cancelled';
  }
  if (
    status === 'executed'
    || execution.includes('executed')
    || execution.includes('camp completed')
    || execution.includes('marked executed')
  ) {
    return 'Executed';
  }
  return 'Planned';
}

/** Chargeable Status for clients: Pending | Chargeable | Non-Chargeable */
export function formatCampRegisterChargeability(row = {}) {
  const value = String(row.chargeableStatus || '').trim().toLowerCase();
  if (!value || value === 'pending' || value === 'planned') return 'Pending';
  if (value === 'non-chargeable' || value === 'non chargeable') return 'Non-Chargeable';
  if (value === 'chargeable' || value === 'partial') return 'Chargeable';
  return 'Pending';
}

function PinGate({ accessId, onSuccess }) {
  const [identifier, setIdentifier] = useState('');
  const [authMode, setAuthMode] = useState('pin'); // 'pin' | 'password'
  const [pin, setPin] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = Boolean(identifier.trim())
    && !busy
    && (authMode === 'pin' ? pin.length === 6 : password.length >= 8);

  async function submit(e) {
    e?.preventDefault?.();
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      const session = await clientOneApi.login({
        identifier: identifier.trim(),
        pin: authMode === 'pin' ? pin.trim() : '',
        password: authMode === 'password' ? password : '',
        accessId,
      });
      onSuccess(session);
    } catch (err) {
      setError(err?.message || 'Could not sign in');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="client-one client-one--gate">
      <div className="client-one-gate">
        <header className="client-one-gate__brand">
          <div className="client-one-gate__lockup">
            <div className="client-one-gate__identity">
              <span className="client-one-gate__mark" aria-hidden="true">
                <span className="client-one-gate__mark-bar client-one-gate__mark-bar--dark" />
                <span className="client-one-gate__mark-bar client-one-gate__mark-bar--light" />
              </span>
              <h1 className="client-one-gate__title">Client One</h1>
            </div>
            <span className="client-one-gate__divider" aria-hidden="true" />
            <p className="client-one-gate__tagline">
              <span>Program operations,</span>
              <span>securely in one place.</span>
            </p>
          </div>
        </header>

        <form className="client-one-gate__card" onSubmit={submit} aria-label="Client One sign-in">
          <div className="client-one-gate__card-head">
            <h2 className="client-one-gate__card-title">Sign in</h2>
            <p className="client-one-gate__card-desc">
              SPOC mobile or email, then PIN or password.
            </p>
          </div>

          <div className="client-one-gate__stack">
            <Input
              label="Mobile or email"
              containerClassName="client-one-gate__field"
              className="client-one-gate__control"
              type="text"
              autoComplete="username"
              inputMode="email"
              value={identifier}
              onChange={(e) => { setIdentifier(e.target.value); setError(''); }}
              required
            />

            <div className="client-one-gate__auth-mode" role="tablist" aria-label="Sign-in method">
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'pin'}
                className={`client-one-gate__auth-mode-btn${authMode === 'pin' ? ' is-active' : ''}`}
                onClick={() => { setAuthMode('pin'); setError(''); }}
              >
                6-digit PIN
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'password'}
                className={`client-one-gate__auth-mode-btn${authMode === 'password' ? ' is-active' : ''}`}
                onClick={() => { setAuthMode('password'); setError(''); }}
              >
                Password
              </button>
            </div>

            {authMode === 'pin' ? (
              <Input
                label="PIN"
                containerClassName="client-one-gate__field"
                className="client-one-gate__control client-one-gate__control--pin"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={pin}
                onChange={(e) => { setPin(e.target.value.replace(/\D+/g, '').slice(0, 6)); setError(''); }}
                placeholder="6 digits"
                maxLength={6}
                required
              />
            ) : (
              <Input
                label="Password"
                containerClassName="client-one-gate__field"
                className="client-one-gate__control"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); setError(''); }}
                placeholder="At least 8 characters"
                required
              />
            )}

            {accessId ? (
              <p className="client-one-gate__hint">
                Program link: <code className="mono-sm">{accessId}</code>
              </p>
            ) : null}

            {error ? (
              <div className="client-one-gate__error" role="alert">
                <p className="client-one-gate__error-text">{error}</p>
              </div>
            ) : null}

            <div className="client-one-gate__actions">
              <Button type="submit" disabled={!canSubmit}>
                {busy ? 'Checking…' : 'Continue'}
              </Button>
            </div>
          </div>

          <p className="client-one-gate__assurance">
            <ShieldCheck size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Read-only access to your authorised program data</span>
          </p>
        </form>
        <EngineeredBy className="engineered-by--gate" />
      </div>
    </div>
  );
}

function PasswordResetGate({ onDone, onSignOut }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = !busy
    && currentPassword.length >= 8
    && newPassword.length >= 8
    && newPassword === confirmPassword
    && newPassword !== '87654321';

  async function submit(e) {
    e?.preventDefault?.();
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match');
      return;
    }
    if (newPassword === '87654321') {
      setError('Choose a password other than the starting password');
      return;
    }
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      const data = await clientOneApi.changePassword({ currentPassword, newPassword });
      onDone?.(data);
    } catch (err) {
      setError(err?.message || 'Could not change password');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="client-one client-one--gate">
      <div className="client-one-gate">
        <form className="client-one-gate__card" onSubmit={submit} aria-label="Reset password">
          <div className="client-one-gate__card-head">
            <h2 className="client-one-gate__card-title">Reset password</h2>
            <p className="client-one-gate__card-desc">
              Set a new password before you continue. The starting password cannot be reused.
            </p>
          </div>
          <div className="client-one-gate__stack">
            <Input
              label="Current password"
              containerClassName="client-one-gate__field"
              className="client-one-gate__control"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => { setCurrentPassword(e.target.value); setError(''); }}
              required
            />
            <Input
              label="New password"
              containerClassName="client-one-gate__field"
              className="client-one-gate__control"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); setError(''); }}
              required
            />
            <Input
              label="Confirm new password"
              containerClassName="client-one-gate__field"
              className="client-one-gate__control"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); setError(''); }}
              required
            />
            {error ? (
              <div className="client-one-gate__error" role="alert">
                <p className="client-one-gate__error-text">{error}</p>
              </div>
            ) : null}
            <div className="client-one-gate__actions">
              <Button type="submit" disabled={!canSubmit}>
                {busy ? 'Saving…' : 'Save password'}
              </Button>
            </div>
            <Button type="button" variant="secondary" disabled={busy} onClick={onSignOut}>
              Sign out
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EmptyState({ children }) {
  return <p className="client-one-empty">{children}</p>;
}

function ClientOnePageHead({ title, actions = null, children = null }) {
  return (
    <header className={`c1-page-head${actions ? ' c1-page-head--with-actions' : ''}`}>
      <h2 className="c1-page-head__title">{title}</h2>
      {actions ? <div className="c1-page-head__actions">{actions}</div> : null}
      {children ? <div className="c1-page-head__filters">{children}</div> : null}
    </header>
  );
}

export default function ClientOneApp({
  mode = 'external',
  onExitPreview = null,
} = {}) {
  const isPreview = mode === 'preview';
  const { accessId: routeAccessId = '' } = useParams();
  const navigate = useNavigate();
  const initialSession = useMemo(() => readClientOneSession(isPreview ? 'preview' : 'external'), [isPreview]);
  const [session, setSession] = useState(initialSession);
  const [tab, setTab] = useState('dashboard');
  const [campsHubTab, setCampsHubTab] = useState('register');
  const [range, setRange] = useState(defaultRange);
  const [calMonth, setCalMonth] = useState(() => monthRange());
  const [dashboard, setDashboard] = useState(null);
  const [camps, setCamps] = useState([]);
  const [hcwRows, setHcwRows] = useState([]);
  const [calendar, setCalendar] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [annexures, setAnnexures] = useState([]);
  const [requestLink, setRequestLink] = useState(null);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState(null);
  const [rebookSeed, setRebookSeed] = useState(null);
  const [rebookBusy, setRebookBusy] = useState(false);
  const [campsSearch, setCampsSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [requestFormOpen, setRequestFormOpen] = useState(false);
  const [rotateConfirmOpen, setRotateConfirmOpen] = useState(false);
  const [deleteDocTarget, setDeleteDocTarget] = useState(null);
  const [pinEditorOpen, setPinEditorOpen] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinMessage, setPinMessage] = useState('');
  const [copied, setCopied] = useState('');
  const [dashFocus, setDashFocus] = useState('camps');
  const [drillDown, setDrillDown] = useState(null);
  const [draftRange, setDraftRange] = useState(defaultRange);
  const [brandImageFailed, setBrandImageFailed] = useState(false);
  const [managePortalOpen, setManagePortalOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const managePortalRef = useRef(null);
  const campsRangeRef = useRef('');

  const features = session?.features || session?.client?.features || DEFAULT_FEATURES;
  const mustChangePassword = !isPreview && Boolean(
    session?.member?.mustChangePassword || session?.client?.member?.mustChangePassword
  );
  const navItems = useMemo(() => visibleNav(features), [features]);
  const campsHubTabs = useMemo(() => visibleCampsHubTabs(features), [features]);
  const showCampsExport = useMemo(() => canExportCamps(features), [features]);
  const showCampsRegister = useMemo(() => canViewCampsRegister(features), [features]);
  const canBookCamps = session?.canBookCamps !== false && session?.client?.canBookCamps !== false;

  const goCampsHub = useCallback((subTab) => {
    setTab('camps');
    if (subTab) setCampsHubTab(subTab);
  }, []);

  const canRebookCamps = canBookCamps
    && features?.deviceBooking !== false
    && campsHubTabs.some((item) => item.id === 'booking');

  const filteredCamps = useMemo(() => {
    const q = String(campsSearch || '').trim().toLowerCase();
    if (!q) return camps;
    return camps.filter((row) => {
      const hay = [
        row?.campId,
        row?.campDate,
        row?.doctorName,
        row?.doctorCode,
        row?.hcwName,
        row?.hcwContact,
        row?.city,
        row?.state,
        row?.pincode,
        row?.campAddress,
        row?.status,
        formatCampRegisterStatus(row),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [camps, campsSearch]);

  useEffect(() => {
    if (!selectedId) return;
    if (filteredCamps.some((row) => String(row._id) === String(selectedId))) return;
    setSelectedId('');
    setDetail(null);
  }, [filteredCamps, selectedId]);

  const startRebook = useCallback(async (campRef) => {
    if (!canRebookCamps || rebookBusy) return;
    const id = typeof campRef === 'object' ? (campRef?._id || campRef?.id) : campRef;
    if (!id) return;
    setRebookBusy(true);
    setError('');
    try {
      const seed = await clientOneApi.camp(id);
      setRebookSeed(seed || (typeof campRef === 'object' ? campRef : null));
      setSelectedId('');
      setDetail(null);
      goCampsHub('booking');
    } catch (err) {
      setError(err?.message || 'Could not load camp for rebook');
    } finally {
      setRebookBusy(false);
    }
  }, [canRebookCamps, rebookBusy, goCampsHub]);

  const clearRebookSeed = useCallback(() => {
    setRebookSeed(null);
  }, []);

  useEffect(() => {
    setClientOneApiMode(isPreview ? 'preview' : 'external');
  }, [isPreview]);

  useEffect(() => {
    if (!managePortalOpen) return undefined;
    const onPointerDown = (event) => {
      if (!managePortalRef.current?.contains(event.target)) {
        setManagePortalOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setManagePortalOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [managePortalOpen]);

  useEffect(() => {
    if (LEGACY_TAB_TO_CAMPS[tab]) {
      setTab('camps');
      setCampsHubTab(LEGACY_TAB_TO_CAMPS[tab]);
      return;
    }
    if (!navItems.some((item) => item.id === tab) && navItems[0]) {
      setTab(navItems[0].id);
    }
  }, [navItems, tab]);

  useEffect(() => {
    if (tab !== 'camps') return;
    if (!campsHubTabs.some((item) => item.id === campsHubTab)) {
      setCampsHubTab(defaultCampsHubTab(features));
    }
  }, [tab, campsHubTabs, campsHubTab, features]);

  useEffect(() => {
    if (!session?.token || mustChangePassword) return undefined;
    let cancelled = false;
    setBusy(true);
    setError('');

    const loaders = [];
    const loadRegister = tab === 'camps'
      && campsHubTab === 'register'
      && canViewCampsRegister(features);

    if (tab === 'dashboard' || loadRegister) {
      loaders.push(
        clientOneApi.dashboard({ from: range.from, to: range.to }).then((dash) => {
          if (cancelled || !dash) return;
          setDashboard(dash);
          if (dash.features) {
            setSession((prev) => {
              if (!prev?.token) return prev;
              const prevFeatures = prev.features || prev.client?.features || null;
              const sameFeatures = JSON.stringify(prevFeatures) === JSON.stringify(dash.features);
              const sameBook = (prev.client?.canBookCamps ?? null) === (dash.client?.canBookCamps ?? null);
              if (sameFeatures && sameBook) return prev;
              const next = {
                ...prev,
                features: dash.features,
                client: {
                  ...(prev.client || {}),
                  ...(dash.client || {}),
                  features: dash.features,
                  canBookCamps: dash.client?.canBookCamps ?? prev.client?.canBookCamps,
                },
              };
              setClientOneSession(next, isPreview ? 'preview' : 'external');
              return next;
            });
          }
        }),
      );
    }
    if (tab === 'dashboard' || loadRegister) {
      const requested = `${range.from}|${range.to}`;
      if (campsRangeRef.current !== requested) setCamps([]);
      loaders.push(
        clientOneApi.loadAllCamps({ from: range.from, to: range.to }).then((rows) => {
          if (cancelled) return;
          campsRangeRef.current = requested;
          setCamps(rows);
        }),
      );
    }
    if (tab === 'hcw') {
      loaders.push(
        clientOneApi.hcw({ from: range.from, to: range.to }).then((rows) => {
          if (!cancelled) setHcwRows(rows || []);
        }),
      );
    }
    if (tab === 'calendar') {
      loaders.push(
        clientOneApi.calendar({ from: calMonth.from, to: calMonth.to }).then((data) => {
          if (!cancelled) setCalendar(data);
        }),
      );
    }
    if (tab === 'invoices') {
      loaders.push(
        clientOneApi.invoices().then((rows) => {
          if (!cancelled) setInvoices(rows || []);
        }),
      );
    }
    if (tab === 'annexures') {
      loaders.push(
        clientOneApi.annexures().then((rows) => {
          if (!cancelled) setAnnexures(rows || []);
        }),
      );
    }
    if (tab === 'purchase-orders') {
      loaders.push(
        clientOneApi.purchaseOrders().then((rows) => {
          if (!cancelled) setPurchaseOrders(rows || []);
        }),
      );
    }

    Promise.all(loaders)
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) {
          clearClientOneSession(isPreview ? 'preview' : 'external');
          setSession(null);
          return;
        }
        setError(err?.message || 'Could not load Client One data');
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });

    return () => { cancelled = true; };
  }, [session?.token, mustChangePassword, tab, campsHubTab, features, range.from, range.to, calMonth.from, calMonth.to, isPreview]);

  const ensureCampsLoaded = () => {
    const requested = `${range.from}|${range.to}`;
    if (!session?.token) return;
    if (campsRangeRef.current === requested) return;
    clientOneApi.loadAllCamps({ from: range.from, to: range.to })
      .then((rows) => {
        campsRangeRef.current = requested;
        setCamps(rows);
      })
      .catch((err) => setError(err?.message || 'Could not load camps'));
  };

  const campsRegisterActive = tab === 'camps' && campsHubTab === 'register';

  useEffect(() => {
    if (!selectedId || !session?.token || (!campsRegisterActive && tab !== 'dashboard')) {
      if (!campsRegisterActive && tab !== 'dashboard') setDetail(null);
      return undefined;
    }
    let cancelled = false;
    clientOneApi.camp(selectedId)
      .then((row) => {
        if (!cancelled) setDetail(row);
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Could not load camp');
      });
    return () => { cancelled = true; };
  }, [selectedId, session?.token, tab, campsRegisterActive]);

  const calDays = useMemo(() => {
    const start = new Date(`${calMonth.from}T12:00:00`);
    const year = start.getFullYear();
    const month = start.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDow; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const key = ymd(new Date(year, month, d));
      cells.push({ day: d, key, events: calendar?.byDate?.[key] || [] });
    }
    return cells;
  }, [calMonth.from, calendar]);

  const client = dashboard?.client || session?.client || {};
  const sessionMember = session?.member || client?.member || null;
  const kpis = dashboard?.kpis || {};
  const brandTitle = String(client.displayName || client.name || '').trim() || 'Client One';
  // Method = Client Master → Program Configuration → Method (stored as campName).
  const brandMethod = String(client.method || client.campName || '').trim();
  const brandImageUrl = client.portalBrandImageUrl
    ? apiUrl(client.portalBrandImageUrl)
    : '';
  const showBrandImage = Boolean(brandImageUrl) && !brandImageFailed;

  useEffect(() => {
    setBrandImageFailed(false);
  }, [brandImageUrl]);

  useEffect(() => {
    if (!session?.token || isPreview || mustChangePassword || features?.campRequestLink === false) return undefined;
    const load = clientOneApi.campRequestLink?.();
    if (!load || typeof load.then !== 'function') return undefined;
    let cancelled = false;
    load
      .then((data) => {
        if (!cancelled) setRequestLink(data);
      })
      .catch(() => {
        if (!cancelled) setRequestLink(null);
      });
    return () => { cancelled = true; };
  }, [session?.token, isPreview, mustChangePassword, features?.campRequestLink]);

  if (!session?.token) {
    if (isPreview) {
      return (
        <div className="client-one">
          <div className="client-one-shell">
            <div className="client-one-card">
              <p className="error-text">Preview session expired. Return to the Client One hub and open the programme again.</p>
              <Button type="button" variant="secondary" onClick={() => onExitPreview?.()}>
                Back to hub
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <PinGate
        accessId={routeAccessId}
        onSuccess={(next) => {
          setSession(next);
          if (routeAccessId && next?.client?.accessId && routeAccessId !== next.client.accessId) {
            navigate(`/o/${next.client.accessId}`, { replace: true });
          }
        }}
      />
    );
  }

  if (mustChangePassword) {
    return (
      <PasswordResetGate
        onSignOut={signOut}
        onDone={(data) => {
          setSession((prev) => {
            if (!prev?.token) return prev;
            const member = data?.member || {
              ...(prev.member || prev.client?.member || {}),
              mustChangePassword: false,
            };
            const next = {
              ...prev,
              member,
              client: prev.client
                ? { ...prev.client, ...(data?.client || {}), member: data?.client?.member || member }
                : prev.client,
            };
            setClientOneSession(next, 'external');
            return next;
          });
        }}
      />
    );
  }

  function submitDateRange() {
    const next = { from: draftRange.from, to: draftRange.to };
    setRange(next);
    setDraftRange(next);
  }

  function clearDateRange() {
    const next = defaultRange();
    setDraftRange(next);
    setRange(next);
  }

  function signOut() {
    clientOneApi.logout();
    setSession(null);
    if (isPreview) {
      onExitPreview?.();
      return;
    }
    navigate('/client-one', { replace: true });
  }

  async function copyText(label, value) {
    if (!value) return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else window.prompt(`Copy ${label}`, value);
      setCopied(label);
      window.setTimeout(() => setCopied(''), 1600);
    } catch {
      setError(`Could not copy ${label}`);
    }
  }

  async function openRequestFormModal() {
    setRequestFormOpen(true);
    setManagePortalOpen(false);
    if (requestLink?.url) return;
    try {
      const data = await clientOneApi.campRequestLink();
      setRequestLink(data);
    } catch (err) {
      setError(err?.message || 'Could not load request form link');
    }
  }

  function closeRequestFormModal() {
    if (busy) return;
    setRequestFormOpen(false);
  }

  function closePinEditor() {
    if (pinBusy) return;
    setPinEditorOpen(false);
    setPinMessage('');
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
  }

  async function submitPinUpdate(e) {
    e?.preventDefault?.();
    const currentPin = currentPinInput.replace(/\D+/g, '').slice(0, 6);
    const pin = newPinInput.replace(/\D+/g, '').slice(0, 6);
    const confirm = confirmPinInput.replace(/\D+/g, '').slice(0, 6);
    if (currentPin.length !== 6 || pin.length !== 6) {
      setPinMessage('Enter current and new 6-digit PINs.');
      return;
    }
    if (pin !== confirm) {
      setPinMessage('New PIN and confirmation do not match.');
      return;
    }
    setPinBusy(true);
    setPinMessage('');
    try {
      const data = await clientOneApi.updatePin({ currentPin, pin });
      setPinMessage(`PIN updated. New PIN: ${data.pin}`);
      setCurrentPinInput('');
      setNewPinInput('');
      setConfirmPinInput('');
    } catch (err) {
      setPinMessage(err?.message || 'Could not update PIN');
    } finally {
      setPinBusy(false);
    }
  }

  function shiftMonth(delta) {
    const base = calMonth.anchor || new Date(`${calMonth.from}T12:00:00`);
    const next = new Date(base.getFullYear(), base.getMonth() + delta, 1);
    setCalMonth(monthRange(next));
  }

  const dateControls = (
    <div className="client-one-date-filter" role="group" aria-label="Filter by date range">
      <label className="client-one-date-field">
        <span className="client-one-date-field__label">From</span>
        <span className="client-one-date-field__control">
          <span className="client-one-date-field__value" aria-hidden="true">
            {formatCompactDate(draftRange.from)}
          </span>
          <input
            type="date"
            className="client-one-date-field__input"
            value={draftRange.from}
            onChange={(e) => setDraftRange((r) => ({ ...r, from: e.target.value }))}
            aria-label="From date"
          />
        </span>
      </label>
      <span className="client-one-date-filter__sep" aria-hidden="true">–</span>
      <label className="client-one-date-field">
        <span className="client-one-date-field__label">To</span>
        <span className="client-one-date-field__control">
          <span className="client-one-date-field__value" aria-hidden="true">
            {formatCompactDate(draftRange.to)}
          </span>
          <input
            type="date"
            className="client-one-date-field__input"
            value={draftRange.to}
            onChange={(e) => setDraftRange((r) => ({ ...r, to: e.target.value }))}
            aria-label="To date"
          />
        </span>
      </label>
      <div className="client-one-date-filter__actions">
        <button
          type="button"
          className="client-one-date-icon-btn client-one-date-icon-btn--apply"
          onClick={submitDateRange}
          title="Apply"
          aria-label="Apply date range"
        >
          <Check size={14} strokeWidth={2.25} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="client-one-date-icon-btn client-one-date-icon-btn--clear"
          onClick={clearDateRange}
          title="Clear"
          aria-label="Clear date range"
        >
          <X size={14} strokeWidth={2.25} aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={[
        'client-one',
        'client-one--app',
        isPreview ? 'client-one--preview' : '',
        tab === 'dashboard' ? 'client-one--overview' : '',
        sidebarCollapsed ? 'client-one--sidebar-collapsed' : '',
      ].filter(Boolean).join(' ')}
    >
      <div className="client-one-layout">
        <aside className="client-one-sidebar" aria-label="Client One navigation">
          <div className="client-one-sidebar__brand">
            {showBrandImage ? (
              <img
                className="client-one-sidebar__logo"
                src={brandImageUrl}
                alt=""
                width={36}
                height={36}
                onError={() => setBrandImageFailed(true)}
              />
            ) : (
              <span className="client-one-sidebar__logo-fallback" aria-hidden="true">
                {brandTitle.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="client-one-sidebar__brand-text">
              <div className="client-one-sidebar__title-line">
                <h1 className="client-one-sidebar__name">{brandTitle}</h1>
                {isPreview ? <span className="client-one-brand__chip">Preview</span> : null}
              </div>
              {brandMethod ? (
                <p className="client-one-sidebar__meta" title="Method">{brandMethod}</p>
              ) : null}
            </div>
          </div>

          <nav className="client-one-sidebar__nav" aria-label="Client One sections">
            {navItems.map((item) => {
              const NavIcon = NAV_ICONS[item.id] || LayoutDashboard;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`client-one-sidebar__link${active ? ' is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  aria-label={item.label}
                  title={item.label}
                  onClick={() => setTab(item.id)}
                >
                  <NavIcon size={16} strokeWidth={1.75} className="client-one-sidebar__icon" aria-hidden="true" />
                  <span className="client-one-sidebar__label">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="client-one-sidebar__footer">
            <div className="client-one-sidebar__programme">
              <span className="client-one-sidebar__programme-name">
                {brandMethod ? `${brandMethod} Programme` : 'Client One'}
              </span>
              <span className="client-one-sidebar__live">
                <span className="client-one-sidebar__live-dot" aria-hidden="true" />
                Live
              </span>
            </div>
            <EngineeredBy className="engineered-by--portal" />
            <button
              type="button"
              className="client-one-sidebar__collapse"
              onClick={() => setSidebarCollapsed((v) => !v)}
              aria-pressed={sidebarCollapsed}
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
              <span className="client-one-sidebar__label">
                {sidebarCollapsed ? 'Expand' : 'Collapse'}
              </span>
            </button>
          </div>
        </aside>

        <div className="client-one-workspace">
          <header className="client-one-workspace__topbar">
            <div className="client-one-workspace__brand">
              {showBrandImage ? (
                <img
                  className="client-one-workspace__brand-logo"
                  src={brandImageUrl}
                  alt={brandTitle}
                  width={120}
                  height={32}
                  onError={() => setBrandImageFailed(true)}
                />
              ) : (
                <>
                  <span className="client-one-workspace__brand-fallback" aria-hidden="true">
                    {brandTitle.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="client-one-workspace__brand-name">{brandTitle}</span>
                </>
              )}
              {isPreview ? (
                <span className="client-one-brand__chip">Preview</span>
              ) : null}
              {sessionMember?.fullName ? (
                <span className="client-one-brand__chip" title={sessionMember.designation || sessionMember.level}>
                  {sessionMember.fullName}
                </span>
              ) : null}
            </div>
            <div className="client-one-header__utility">
              {features?.clinicInsights !== false ? (
                <Button
                  type="button"
                  variant={tab === 'clinic-insights' ? 'primary' : 'secondary'}
                  size="compact"
                  icon={<Activity size={14} strokeWidth={1.75} aria-hidden="true" />}
                  onClick={() => setTab('clinic-insights')}
                  aria-pressed={tab === 'clinic-insights'}
                  aria-label="Clinic Insights"
                  title="Clinic Insights"
                >
                  Clinic Insights
                </Button>
              ) : null}
              {!isPreview ? (
                <div className="client-one-manage-portal" ref={managePortalRef}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="compact"
                    aria-haspopup="menu"
                    aria-expanded={managePortalOpen}
                    aria-label="Manage Portal"
                    title="Manage Portal"
                    icon={<Settings size={14} strokeWidth={1.75} />}
                    iconRight={<ChevronDown size={14} strokeWidth={1.75} />}
                    onClick={() => setManagePortalOpen((open) => !open)}
                  >
                    Manage Portal
                  </Button>
                  {managePortalOpen ? (
                    <div className="client-one-manage-portal__menu" role="menu" aria-label="Manage Portal">
                      {features?.campRequestLink !== false ? (
                        <button
                          type="button"
                          role="menuitem"
                          className="client-one-manage-portal__item"
                          onClick={() => {
                            openRequestFormModal();
                          }}
                        >
                          <Link2 size={14} aria-hidden="true" />
                          Request Form
                        </button>
                      ) : null}
                      <button
                        type="button"
                        role="menuitem"
                        className="client-one-manage-portal__item"
                        onClick={() => {
                          setPinEditorOpen(true);
                          setPinMessage('');
                          setManagePortalOpen(false);
                        }}
                      >
                        <Pencil size={14} aria-hidden="true" />
                        Update PIN
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                size="compact"
                icon={<LogOut size={14} strokeWidth={1.75} />}
                onClick={signOut}
                aria-label={isPreview ? 'Exit preview' : 'Sign out'}
                title={isPreview ? 'Exit preview' : 'Sign out'}
              >
                {isPreview ? 'Exit preview' : 'Sign out'}
              </Button>
            </div>
          </header>

          <div className="client-one-workspace__body">
        {error ? <p className="error-text">{error}</p> : null}

        {tab === 'dashboard' ? (
          <section
            className={`client-one-dashboard-wrap${busy ? ' is-loading' : ''}`}
            aria-busy={busy}
          >
            {drillDown ? (
              <>
                <ClientOneDrillDownView
                  drillDown={drillDown}
                  camps={camps}
                  range={range}
                  client={client}
                  onBack={() => {
                    setDrillDown(null);
                    setSelectedId('');
                    setDetail(null);
                  }}
                  onSelectCamp={(id) => setSelectedId(id)}
                  selectedCampId={selectedId}
                />
                {detail ? (
                  <div className="client-one-detail">
                    <div className="client-one-detail__head">
                      <h3>{detail.campId || 'Camp detail'}</h3>
                      <div className="c1-camp-detail-actions">
                        {canRebookCamps ? (
                          <button
                            type="button"
                            className="btn secondary btn-compact"
                            disabled={rebookBusy}
                            onClick={() => startRebook(detail)}
                          >
                            Rebook
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="btn secondary btn-compact"
                          onClick={() => {
                            setSelectedId('');
                            setDetail(null);
                          }}
                        >
                          Close
                        </button>
                      </div>
                    </div>
                      <dl className="client-one-facts">
                      <div><dt>Status</dt><dd>{formatCampRegisterStatus(detail)}</dd></div>
                      <div><dt>Chargeability</dt><dd>{formatCampRegisterChargeability(detail)}</dd></div>
                      <div><dt>Schedule</dt><dd>{[detail.campDate, detail.startTime, detail.endTime].filter(Boolean).join(' · ') || '—'}</dd></div>
                      <div><dt>Assignment</dt><dd>{formatStatus(detail.assignmentStatus)}</dd></div>
                      <div><dt>HCW</dt><dd>{detail.hcwName || 'Unassigned'}{detail.hcwContact ? ` · ${detail.hcwContact}` : ''}</dd></div>
                      <div><dt>Category</dt><dd>{detail.hcwCategory || '—'}</dd></div>
                      <div><dt>Address</dt><dd>{detail.campAddress || [detail.city, detail.state, detail.pincode].filter(Boolean).join(', ') || '—'}</dd></div>
                      <div><dt>In / Out</dt><dd>{[detail.inTime, detail.outTime].filter(Boolean).join(' → ') || '—'}</dd></div>
                      <div><dt>Punctuality</dt><dd>{formatStatus(detail.punctuality)}</dd></div>
                      <div><dt>Attire</dt><dd>{formatStatus(detail.attire)}</dd></div>
                      <div><dt>Patients</dt><dd>{detail.actualPatients ?? '—'}</dd></div>
                    </dl>
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <ClientOnePageHead title="Operations Overview">
                  {dateControls}
                </ClientOnePageHead>
                <ClientOneHeroKpis
                  kpis={kpis}
                  focus={dashFocus}
                  onFocusChange={setDashFocus}
                  onDrillDown={(payload) => {
                    setDrillDown(payload);
                    ensureCampsLoaded();
                  }}
                />
                <ClientOneDashboardCharts
                  charts={dashboard?.charts || {}}
                  leaderboards={dashboard?.leaderboards || {}}
                  focus={dashFocus}
                  onDrillDown={(payload) => {
                    setDrillDown(payload);
                    ensureCampsLoaded();
                  }}
                />
              </>
            )}
          </section>
        ) : null}

        {tab === 'camps' ? (
          <section className="client-one-section-wrap">
            <header className="c1-camps-head">
              <div className="c1-camps-head__lead">
                {campsHubTabs.length > 0 ? (
                  <div className="client-one-subnav" role="tablist" aria-label="Camps sections">
                    {campsHubTabs.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={campsHubTab === item.id}
                        className={`client-one-subnav__tab${campsHubTab === item.id ? ' is-active' : ''}`}
                        onClick={() => setCampsHubTab(item.id)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              {campsHubTab === 'register' ? (
                <div className="c1-camps-head__tools">
                  <label className="c1-camps-search">
                    <Search size={14} strokeWidth={1.85} aria-hidden="true" />
                    <input
                      type="search"
                      value={campsSearch}
                      onChange={(e) => setCampsSearch(e.target.value)}
                      placeholder="Search doctor, date, city…"
                      aria-label="Search camps by doctor, date, city, or camp ID"
                    />
                    {campsSearch ? (
                      <button
                        type="button"
                        className="c1-camps-search__clear"
                        aria-label="Clear camps search"
                        onClick={() => setCampsSearch('')}
                      >
                        <X size={14} strokeWidth={1.85} aria-hidden="true" />
                      </button>
                    ) : null}
                  </label>
                  {dateControls}
                  {showCampsExport ? (
                    <Button
                      type="button"
                      size="compact"
                      onClick={() => clientOneApi.exportMis(range).catch((err) => setError(err.message))}
                    >
                      Export
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </header>

            {campsHubTab === 'register' ? (
              showCampsRegister ? (
                <section className="client-one-card" aria-busy={busy}>
                  <div className="table-wrap">
                    <table className="client-one-table">
                      <thead>
                        <tr>
                          <th>Camp</th>
                          <th>Status</th>
                          <th>Doctor</th>
                          <th>HCW details</th>
                          <th>Location</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCamps.map((row) => (
                          <tr key={row._id} className={selectedId === row._id ? 'is-selected' : ''}>
                            <td>
                              <div className="c1-cell-stack">
                                <span className="c1-cell-stack__primary">{formatCampRegisterDate(row.campDate)}</span>
                                <span className="c1-cell-stack__secondary">{row.campId || '—'}</span>
                              </div>
                            </td>
                            <td>
                              <div className="c1-cell-stack">
                                <span className="c1-cell-stack__primary">{formatCampRegisterStatus(row)}</span>
                                <span className="c1-cell-stack__secondary">{formatCampRegisterChargeability(row)}</span>
                              </div>
                            </td>
                            <td>
                              <div className="c1-cell-stack">
                                <span className="c1-cell-stack__primary">{row.doctorName || '—'}</span>
                                <span className="c1-cell-stack__secondary">
                                  {row.doctorCode ? `Code ${row.doctorCode}` : 'No legacy code'}
                                </span>
                              </div>
                            </td>
                            <td>
                              <div className="c1-cell-stack">
                                <span className="c1-cell-stack__primary">{row.hcwName || 'Unassigned'}</span>
                                <span className="c1-cell-stack__secondary">{row.hcwContact || '—'}</span>
                              </div>
                            </td>
                            <td>
                              <div className="c1-cell-stack">
                                <span className="c1-cell-stack__primary">{row.city || '—'}</span>
                                <span className="c1-cell-stack__secondary">{row.state || '—'}</span>
                              </div>
                            </td>
                            <td>
                              <div className="c1-camp-row-actions">
                                <button type="button" className="linkish" onClick={() => setSelectedId(row._id)}>
                                  View
                                </button>
                                {canRebookCamps ? (
                                  <button
                                    type="button"
                                    className="linkish"
                                    disabled={rebookBusy}
                                    onClick={() => startRebook(row)}
                                  >
                                    Rebook
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        ))}
                        {!camps.length && !busy ? (
                          <tr><td colSpan={6}>No camps in this period.</td></tr>
                        ) : null}
                        {camps.length > 0 && !filteredCamps.length && !busy ? (
                          <tr>
                            <td colSpan={6}>
                              No camps match “{campsSearch.trim()}”. Try another doctor, date, or city.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>

                  {detail ? (
                    <div className="client-one-detail">
                      <div className="client-one-detail__head">
                        <h3>{detail.campId || 'Camp detail'}</h3>
                        <div className="c1-camp-detail-actions">
                          {canRebookCamps ? (
                            <button
                              type="button"
                              className="btn secondary btn-compact"
                              disabled={rebookBusy}
                              onClick={() => startRebook(detail)}
                            >
                              Rebook
                            </button>
                          ) : null}
                          <button type="button" className="btn secondary btn-compact" onClick={() => { setSelectedId(''); setDetail(null); }}>
                            Close
                          </button>
                        </div>
                      </div>
                      <dl className="client-one-facts">
                        <div><dt>Status</dt><dd>{formatCampRegisterStatus(detail)}</dd></div>
                        <div><dt>Chargeability</dt><dd>{formatCampRegisterChargeability(detail)}</dd></div>
                        <div><dt>Schedule</dt><dd>{[detail.campDate, detail.startTime, detail.endTime].filter(Boolean).join(' · ') || '—'}</dd></div>
                        <div><dt>Assignment</dt><dd>{formatStatus(detail.assignmentStatus)}</dd></div>
                        <div><dt>HCW</dt><dd>{detail.hcwName || 'Unassigned'}{detail.hcwContact ? ` · ${detail.hcwContact}` : ''}</dd></div>
                        <div><dt>Category</dt><dd>{detail.hcwCategory || '—'}</dd></div>
                        <div><dt>Address</dt><dd>{detail.campAddress || [detail.city, detail.state, detail.pincode].filter(Boolean).join(', ') || '—'}</dd></div>
                        <div><dt>In / Out</dt><dd>{[detail.inTime, detail.outTime].filter(Boolean).join(' → ') || '—'}</dd></div>
                        <div><dt>Punctuality</dt><dd>{formatStatus(detail.punctuality)}</dd></div>
                        <div><dt>Attire</dt><dd>{formatStatus(detail.attire)}</dd></div>
                        <div><dt>Patients</dt><dd>{detail.actualPatients ?? '—'}</dd></div>
                      </dl>
                    </div>
                  ) : null}
                </section>
              ) : (
                <section className="client-one-card">
                  <EmptyState>
                    {showCampsExport
                      ? 'Use Export to download camp data for this period.'
                      : 'Camp register is not enabled for this programme.'}
                  </EmptyState>
                </section>
              )
            ) : null}

            {campsHubTab === 'booking' ? (
              <ClientOneDeviceBooking
                canBookCamps={canBookCamps}
                rebookSeed={rebookSeed}
                onRebookConsumed={clearRebookSeed}
              />
            ) : null}
          </section>
        ) : null}

        {tab === 'hcw' ? (
          <section className="client-one-card" aria-busy={busy}>
            <div className="table-wrap">
              <table className="client-one-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Camp</th>
                    <th>HCW</th>
                    <th>Contact</th>
                    <th>Category</th>
                    <th>Assignment</th>
                  </tr>
                </thead>
                <tbody>
                  {hcwRows.map((row) => (
                    <tr key={`${row._id}-${row.hcwName}`}>
                      <td>{row.campDate || '—'}</td>
                      <td>{row.campId || '—'}</td>
                      <td>{row.hcwName || 'Unassigned'}</td>
                      <td>{row.hcwContact || '—'}</td>
                      <td>{row.hcwCategory || '—'}</td>
                      <td>{formatStatus(row.assignmentStatus)}</td>
                    </tr>
                  ))}
                  {!hcwRows.length && !busy ? (
                    <tr><td colSpan={6}>No HCW assignments in this period.</td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {tab === 'calendar' ? (
          <section className="client-one-card" aria-busy={busy}>
            <div className="client-one-toolbar">
              <Button type="button" variant="secondary" onClick={() => shiftMonth(-1)}>Previous</Button>
              <strong className="client-one-month-label">
                {new Date(`${calMonth.from}T12:00:00`).toLocaleString(undefined, { month: 'long', year: 'numeric' })}
              </strong>
              <Button type="button" variant="secondary" onClick={() => shiftMonth(1)}>Next</Button>
              <div className="client-one-legend">
                <span className="is-upcoming">Upcoming</span>
                <span className="is-completed">Completed</span>
                <span className="is-cancelled">Cancelled</span>
              </div>
            </div>
            <div className="client-one-cal-grid" role="grid" aria-label="Camp calendar">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="client-one-cal-head">{d}</div>
              ))}
              {calDays.map((cell, idx) => (
                <div key={cell ? cell.key : `pad-${idx}`} className={`client-one-cal-cell${cell ? '' : ' is-pad'}`}>
                  {cell ? (
                    <>
                      <div className="client-one-cal-day">{cell.day}</div>
                      <div className="client-one-cal-events">
                        {cell.events.slice(0, 3).map((ev) => (
                          <button
                            key={ev._id}
                            type="button"
                            className={`client-one-cal-chip is-${ev.bucket}`}
                            title={`${ev.campId || 'Camp'} · ${formatStatus(ev.status)}`}
                            onClick={() => { goCampsHub('register'); setSelectedId(ev._id); }}
                          >
                            {ev.campId || formatStatus(ev.status)}
                          </button>
                        ))}
                        {cell.events.length > 3 ? (
                          <span className="meta-text">+{cell.events.length - 3} more</span>
                        ) : null}
                      </div>
                    </>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {tab === 'invoices' ? (
          <section className="client-one-section-wrap">
            <ClientOnePageHead title="Incoming Docs">
              {dateControls}
            </ClientOnePageHead>
            <section className="client-one-card" aria-busy={busy}>
              <div className="table-wrap">
                <table className="client-one-table">
                  <thead>
                    <tr>
                      <th>Number</th>
                      <th>Date</th>
                      <th>Period</th>
                      <th>Status</th>
                      <th>Amount</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((row) => (
                      <tr key={row._id}>
                        <td>{row.documentNumber || '—'}</td>
                        <td>{row.documentDate || '—'}</td>
                        <td>{row.servicePeriod || row.projectName || '—'}</td>
                        <td>{formatStatus(row.status)}</td>
                        <td>{row.grandTotal == null ? '—' : Number(row.grandTotal).toLocaleString('en-IN')}</td>
                        <td>
                          <button
                            type="button"
                            className="linkish"
                            onClick={() => clientOneApi.downloadInvoicePdf(row._id, `${row.documentNumber || 'invoice'}.pdf`).catch((err) => setError(err.message))}
                          >
                            Download
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!invoices.length && !busy ? (
                      <tr><td colSpan={6}>No issued invoices for this programme yet.</td></tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </section>
          </section>
        ) : null}

        {tab === 'annexures' ? (
          <section className="client-one-card" aria-busy={busy}>
            <div className="table-wrap">
              <table className="client-one-table">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>Type</th>
                    <th>Date</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {annexures.map((row) => (
                    <tr key={row.id}>
                      <td>{row.fileName}</td>
                      <td>{row.label || row.kind}</td>
                      <td>{row.uploadedAt || '—'}</td>
                      <td>
                        <button
                          type="button"
                          className="linkish"
                          onClick={() => clientOneApi.downloadAnnexure(row.id, row.fileName).catch((err) => setError(err.message))}
                        >
                          Download
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!annexures.length && !busy ? (
                    <tr><td colSpan={4}>No annexures available yet.</td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {tab === 'clinic-insights' ? (
          <ClientOneClinicInsights />
        ) : null}

        {tab === 'request-link' ? (
          <ClientOneUserBase />
        ) : null}

        {tab === 'purchase-orders' ? (
          <section className="client-one-section-wrap">
            <ClientOnePageHead
              title="Outgoing Docs"
              actions={(
                <label className="client-one-upload client-one-upload--inline">
                  <span className="btn btn-compact">Uploader</span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,application/pdf,image/*"
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = '';
                      if (!files.length) return;
                      setBusy(true);
                      try {
                        const rows = await clientOneApi.uploadPurchaseOrders(files);
                        setPurchaseOrders(rows || []);
                      } catch (err) {
                        setError(err?.message || 'Upload failed');
                      } finally {
                        setBusy(false);
                      }
                    }}
                  />
                </label>
              )}
            >
              {dateControls}
            </ClientOnePageHead>
            <section className="client-one-card" aria-busy={busy}>
              <div className="table-wrap">
                <table className="client-one-table">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th>Uploaded</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {purchaseOrders.flatMap((po) => (
                      (po.files || []).map((file) => (
                        <tr key={`${po.id}-${file.id}`}>
                          <td>{file.fileName || '—'}</td>
                          <td>{formatUploadTimestamp(file.uploadedAt)}</td>
                          <td>
                            <div className="client-one-file-links">
                              <button
                                type="button"
                                className="linkish"
                                onClick={() => clientOneApi.downloadPoFile(po.id, file.id, file.fileName).catch((err) => setError(err.message))}
                              >
                                Download
                              </button>
                              <button
                                type="button"
                                className="linkish client-one-file-links__danger"
                                onClick={() => setDeleteDocTarget({
                                  poId: po.id,
                                  fileId: file.id,
                                  fileName: file.fileName || 'this file',
                                })}
                              >
                                Remove
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ))}
                    {!purchaseOrders.some((po) => (po.files || []).length) && !busy ? (
                      <tr><td colSpan={3}>No outgoing documents uploaded yet.</td></tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </section>
          </section>
        ) : null}
          </div>
        </div>
      </div>

      {!isPreview ? (
        <>
          <ModalShell
            open={requestFormOpen}
            onClose={closeRequestFormModal}
            title="Request Form"
            panelClassName="modal-card modal-card--sm client-one-request-form-modal"
            closeOnOverlayClick={!busy}
          >
            <p className="meta-text client-one-request-form-modal__hint">
              Share this link so authorised users can submit camp requests.
            </p>
            {requestLink?.url ? (
              <div className="client-one-link-box client-one-link-box--modal">
                <code>{requestLink.url}</code>
              </div>
            ) : (
              <EmptyState>{busy ? 'Loading…' : 'No request form link is available yet.'}</EmptyState>
            )}
            <div className="client-one-pin-actions client-one-request-form-modal__actions">
              <Button
                type="button"
                variant="secondary"
                size="compact"
                disabled={busy || !requestLink?.url}
                onClick={() => setRotateConfirmOpen(true)}
              >
                Rotate link
              </Button>
              <Button
                type="button"
                size="compact"
                disabled={busy || !requestLink?.url}
                onClick={() => copyText('request-form', requestLink.url)}
              >
                {copied === 'request-form' ? 'Copied' : 'Copy link'}
              </Button>
            </div>
          </ModalShell>

          <ModalShell
            open={pinEditorOpen}
            onClose={closePinEditor}
            title="Update PIN"
            panelClassName="modal-card modal-card--sm client-one-pin-editor-modal"
            closeOnOverlayClick={!pinBusy}
          >
            <p className="meta-text client-one-pin-editor-modal__hint">
              Enter your current PIN and set a new one.
            </p>
            <form className="client-one-pin-editor-form" onSubmit={submitPinUpdate}>
              <div className="client-one-pin-editor-form__fields">
                <Input
                  label="Current PIN"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={currentPinInput}
                  onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                  autoComplete="current-password"
                  required
                />
                <Input
                  label="New PIN"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                  autoComplete="new-password"
                  required
                />
                <Input
                  label="Confirm PIN"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                  autoComplete="new-password"
                  required
                />
              </div>
              {pinMessage ? <p className="meta-text client-one-pin-message">{pinMessage}</p> : null}
              <div className="client-one-pin-actions">
                <Button type="button" variant="secondary" size="compact" disabled={pinBusy} onClick={closePinEditor}>
                  Cancel
                </Button>
                <Button type="submit" size="compact" disabled={pinBusy}>
                  {pinBusy ? 'Saving…' : 'Save PIN'}
                </Button>
              </div>
            </form>
          </ModalShell>
        </>
      ) : null}

      <ConfirmDialog
        open={rotateConfirmOpen}
        title="Rotate request form link?"
        message="The previous request form link stops working immediately. Share the new link with your teams."
        confirmLabel="Rotate link"
        confirmVariant="danger"
        onCancel={() => setRotateConfirmOpen(false)}
        onConfirm={async () => {
          setRotateConfirmOpen(false);
          setBusy(true);
          try {
            const data = await clientOneApi.rotateCampRequestLink();
            setRequestLink(data);
            if (data?.url) copyText('request-form', data.url);
          } catch (err) {
            setError(err?.message || 'Could not rotate request form link');
          } finally {
            setBusy(false);
          }
        }}
      />

      <DeleteConfirmDialog
        open={Boolean(deleteDocTarget)}
        title="Remove document?"
        message={
          deleteDocTarget
            ? `Remove “${deleteDocTarget.fileName}”? This cannot be undone.`
            : 'Remove this document? This cannot be undone.'
        }
        confirmLabel="Remove"
        confirmVariant="danger"
        loading={busy}
        reasonPlaceholder="Why is this being removed?"
        onCancel={() => {
          if (!busy) setDeleteDocTarget(null);
        }}
        onConfirm={async (deletionReason) => {
          const target = deleteDocTarget;
          if (!target?.poId || !target?.fileId) return;
          setBusy(true);
          try {
            const rows = await clientOneApi.deletePoFile(target.poId, target.fileId, deletionReason);
            setPurchaseOrders(rows || []);
            setDeleteDocTarget(null);
          } catch (err) {
            setError(err?.message || 'Could not remove document');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
