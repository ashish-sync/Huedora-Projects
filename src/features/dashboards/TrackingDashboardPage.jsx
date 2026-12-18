import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LayoutGrid } from 'lucide-react';
import { MODULE, ACTION } from '../../shared/labels.js';
import { useAuth } from '../../shared/auth.jsx';
import { api, downloadExcel } from '../../shared/api.js';
import { formatDateRangeLabel } from '../../shared/dateFormat.js';
import PageShell from '../../components/ui/PageShell.jsx';
import FeedbackBanner from '../../components/ui/FeedbackBanner.jsx';
import OpsReviewHeader, { OpsReviewSlotProvider } from './OpsReviewHeader.jsx';
import OpsOverviewBoard from './OpsOverviewBoard.jsx';
import { ModulePicker, ReviewResults } from './OpsModuleReview.jsx';
import { buildOpsReviewReturnTo, withOpsReviewReturnTo } from './opsReviewReturn.js';
import {
  OPS_PRESETS, applyRangeToParams, detectPreset, initialRangeFromSearch, rangeForPreset,
} from './opsDashboardRange.js';

const LogisticsHubPage = lazy(() => import('../logistics/LogisticsHubPage.jsx'));
const CampOperationsBoard = lazy(() => import('../camps/components/CampOperationsBoard.jsx'));
const AuditPage = lazy(() => import('../audit/AuditPage.jsx'));
const UsersPage = lazy(() => import('../users/UsersPage.jsx'));
const NotificationsPage = lazy(() => import('../notifications/NotificationsPage.jsx'));
const ImportsPage = lazy(() => import('../imports/ImportsPage.jsx'));

/** These modules show their own page inside the review instead of the summary and table. */
const EMBEDDED_REVIEW = new Set(['logistics', 'camps', 'audit', 'users', 'notifications', 'imports']);

const REVIEW_TOTAL_LABELS = {
  assets: 'Total assets',
  agreements: 'Total documents',
  contacts: 'Total contacts',
  verifications: 'Total verifications',
  'asset-requests': 'Total requests',
  finance: 'Total records',
  'master-data': 'Total records',
  movements: 'Total issuances',
};

const VIEWS = [
  { id: 'overview', label: 'Overview' },
  { id: 'drilldown', label: 'Module review' },
];

function rangeParams(from, to, extra = {}) {
  const params = new URLSearchParams(extra);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  return params.toString();
}

function rangeText(from, to) {
  return from || to ? formatDateRangeLabel(from, to) : 'All time';
}

export default function TrackingDashboardPage() {
  const { can, isSuperAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const canDownload = can('dashboards:read') || can('*');
  const canSeeCampOps = can('camps:read') || can('camps:request') || can('camps:approve') || can('*');
  const showAssetValue = can('assets:view-value') || can('*');
  const canManageAccess = Boolean(isSuperAdmin?.());

  const moduleParam = searchParams.get('module') || '';
  const tabParam = searchParams.get('tab');
  const wantsCampReview = canSeeCampOps && (moduleParam === 'camps' || tabParam === 'campOne');

  const [view, setView] = useState(
    tabParam === 'drilldown' || tabParam === 'campOne' || moduleParam ? 'drilldown' : 'overview',
  );
  const [bootRange] = useState(() => initialRangeFromSearch(searchParams));
  const [from, setFrom] = useState(bootRange.from);
  const [to, setTo] = useState(bootRange.to);
  const [preset, setPreset] = useState(bootRange.preset);

  const [modules, setModules] = useState([]);
  const [moduleId, setModuleId] = useState(wantsCampReview ? 'camps' : moduleParam);
  const [submitted, setSubmitted] = useState(wantsCampReview);
  const [data, setData] = useState(null);
  const [reviewedRange, setReviewedRange] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const reviewRequest = useRef(0);

  const [overviewData, setOverviewData] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState('');
  const overviewRequest = useRef(0);

  const isEmbeddedModule = EMBEDDED_REVIEW.has(moduleId);
  const reviewing = view === 'drilldown' && submitted;

  // Only the latest request may update the screen: dates can change faster than answers arrive.
  const loadOverviewKpis = useCallback(async () => {
    overviewRequest.current += 1;
    const request = overviewRequest.current;
    const isLatest = () => request === overviewRequest.current;
    setOverviewLoading(true);
    setOverviewError('');
    try {
      const q = rangeParams(from, to);
      const res = await api(`/dashboards/ops-overview-kpis${q ? `?${q}` : ''}`);
      if (isLatest()) setOverviewData(res.data || null);
    } catch (err) {
      if (isLatest()) {
        setOverviewData(null);
        setOverviewError(err.message || 'Unable to load the dashboard figures.');
      }
    } finally {
      if (isLatest()) setOverviewLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    if (view === 'overview') loadOverviewKpis();
  }, [view, loadOverviewKpis]);

  useEffect(() => {
    api('/dashboards/modules')
      .then((r) => setModules(r.data || []))
      .catch((e) => setError(e.message));
  }, []);

  // Keep the dates in the address so Back and shared links restore them.
  useEffect(() => {
    setSearchParams((prev) => {
      if (
        (prev.get('from') || '') === from
        && (prev.get('to') || '') === to
        && (prev.get('preset') || '') === preset
      ) return prev;
      return applyRangeToParams(new URLSearchParams(prev), from, to, preset);
    }, { replace: true });
  }, [from, to, preset, setSearchParams]);

  useEffect(() => {
    if (!wantsCampReview) return;
    setView('drilldown');
    setModuleId('camps');
    setSubmitted(true);
  }, [wantsCampReview]);

  const writeAddress = (tab, module, range = { from, to, preset }) => {
    setSearchParams((prev) => {
      const params = applyRangeToParams(new URLSearchParams(prev), range.from, range.to, range.preset);
      params.set('tab', tab);
      if (module) params.set('module', module);
      else params.delete('module');
      return params;
    }, { replace: true });
  };

  const runReview = async (id, range = { from, to, preset }) => {
    if (!id) {
      setError('Select a module to review');
      return;
    }
    reviewRequest.current += 1;
    const request = reviewRequest.current;
    const isLatest = () => request === reviewRequest.current;
    setError('');
    if (id !== moduleId) setData(null);
    setModuleId(id);
    setSubmitted(true);
    setView('drilldown');
    writeAddress('drilldown', id, range);
    if (EMBEDDED_REVIEW.has(id)) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api(`/dashboards/module-review?${rangeParams(range.from, range.to, { module: id })}`);
      if (!isLatest()) return;
      setData(res.data);
      setReviewedRange(rangeText(range.from, range.to));
    } catch (err) {
      if (!isLatest()) return;
      setData(null);
      setError(err.message);
    } finally {
      if (isLatest()) setLoading(false);
    }
  };

  // A link straight to a module opens that review (Camp One is handled above).
  const openLinkedModule = useRef(view === 'drilldown' && !wantsCampReview ? moduleParam : '');
  useEffect(() => {
    const id = openLinkedModule.current;
    openLinkedModule.current = '';
    if (id) runReview(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, for the address the page was opened with
  }, []);

  const showAllModules = () => {
    reviewRequest.current += 1;
    setView('drilldown');
    setSubmitted(false);
    setModuleId('');
    setData(null);
    setLoading(false);
    setError('');
    writeAddress('drilldown', '');
  };

  const setDashboardView = (next) => {
    if (next === view) return;
    setView(next);
    writeAddress(next, next === 'drilldown' ? moduleId : '');
  };

  const setRange = (range) => {
    setFrom(range.from);
    setTo(range.to);
    setPreset(range.preset);
  };

  const onFrom = (next) => setRange({ from: next, to, preset: detectPreset(next, to) });
  const onTo = (next) => setRange({ from, to: next, preset: detectPreset(from, next) });

  const applyPreset = (id) => {
    const range = { ...rangeForPreset(id), preset: id };
    setRange(range);
    if (reviewing && !isEmbeddedModule) runReview(moduleId, range);
  };

  const clearReview = () => {
    const range = { from: '', to: '', preset: 'all' };
    setRange(range);
    if (!isEmbeddedModule) {
      runReview(moduleId, range);
      return;
    }
    setError('');
    setSearchParams((prev) => {
      const params = applyRangeToParams(new URLSearchParams(prev), '', '', 'all');
      for (const key of ['client', 'campaign', 'campaignType', 'assignedUser']) params.delete(key);
      return params;
    }, { replace: true });
  };

  const downloadReview = async () => {
    if (!moduleId || isEmbeddedModule) return;
    setExportBusy(true);
    setError('');
    try {
      const name = (data?.moduleLabel || moduleId).replace(/\s+/g, '_');
      await downloadExcel(
        `/dashboards/module-review/export?${rangeParams(from, to, { module: moduleId })}`,
        `TYLO_One_${name}_Review.xlsx`,
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setExportBusy(false);
    }
  };

  const campReviewReturnTo = buildOpsReviewReturnTo({
    from,
    to,
    preset,
    client: searchParams.get('client') || '',
    campaign: searchParams.get('campaign') || '',
    campaignType: searchParams.get('campaignType') || '',
    assignedUser: searchParams.get('assignedUser') || '',
  });

  const moduleLink = {
    logistics: { label: 'Open Movement One', to: '/movement-one' },
    camps: {
      label: 'Open Camp One',
      to: `/camp-one/manage?${withOpsReviewReturnTo(new URLSearchParams(), campReviewReturnTo)}`,
      state: { returnTo: campReviewReturnTo },
    },
    audit: { label: 'Open Activity Log', to: '/audit' },
    users: canManageAccess ? { label: 'Manage access', to: '/access-control' } : null,
    notifications: { label: 'Open inbox', to: '/notifications' },
    imports: { label: 'Open uploads', to: '/imports' },
  }[moduleId];

  const fallbackTotal = useMemo(() => {
    if (!submitted || isEmbeddedModule || !data) return null;
    return {
      label: REVIEW_TOTAL_LABELS[moduleId] || 'Total records',
      value: data.summary?.total ?? data.total ?? data.rows?.length ?? 0,
      href: data.linkTo || '',
    };
  }, [submitted, isEmbeddedModule, data, moduleId]);

  const embedded = {
    logistics: () => <LogisticsHubPage embedded initialFrom={from} initialTo={to} />,
    camps: () => (canSeeCampOps
      ? <CampOperationsBoard embedded initialFrom={from} initialTo={to} reviewPreset={preset} />
      : null),
    audit: () => <AuditPage embedded initialFrom={from} initialTo={to} />,
    users: () => <UsersPage embedded />,
    notifications: () => <NotificationsPage embedded />,
    imports: () => <ImportsPage embedded />,
  }[moduleId];

  return (
    <PageShell
      className="ops-dashboard-page"
      breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: MODULE.DASHBOARD }]}
      title={MODULE.DASHBOARD}
      description="Camps, finance, stock, assets and people in one place"
      actions={(
        <div className="ops-dash-actions">
          {reviewing ? (
            <div className="ops-dash-actions__links">
              <button type="button" className="btn secondary btn-compact" onClick={showAllModules}>
                <LayoutGrid size={15} aria-hidden="true" /> All modules
              </button>
              {moduleLink ? (
                <Link className="btn secondary btn-compact" to={moduleLink.to} state={moduleLink.state}>
                  {moduleLink.label}
                </Link>
              ) : null}
              {canDownload && data && !isEmbeddedModule ? (
                <button
                  className="btn secondary btn-compact"
                  type="button"
                  disabled={exportBusy || loading}
                  onClick={downloadReview}
                >
                  {exportBusy ? ACTION.DOWNLOADING : ACTION.DOWNLOAD_EXCEL}
                </button>
              ) : null}
            </div>
          ) : null}
          <div className="ops-view-toggle" role="tablist" aria-label="Dashboard view">
            {VIEWS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={view === item.id}
                className={`ops-view-chip${view === item.id ? ' is-active' : ''}`}
                onClick={() => setDashboardView(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    >
      {error && view === 'drilldown' ? <FeedbackBanner variant="error">{error}</FeedbackBanner> : null}

      {view === 'overview' ? (
        <OpsOverviewBoard
          data={overviewData}
          loading={overviewLoading}
          error={overviewError}
          showValue={showAssetValue}
          from={from}
          to={to}
          preset={preset}
          presets={OPS_PRESETS}
          onFrom={onFrom}
          onTo={onTo}
          onPreset={applyPreset}
          onRefresh={loadOverviewKpis}
        />
      ) : null}

      {view === 'drilldown' && !submitted ? (
        <ModulePicker modules={modules} rangeLabel={rangeText(from, to)} onPick={(id) => runReview(id)} />
      ) : null}

      {reviewing ? (
        <OpsReviewSlotProvider>
          <OpsReviewHeader
            presets={OPS_PRESETS}
            preset={preset}
            onPreset={applyPreset}
            from={from}
            to={to}
            onFrom={onFrom}
            onTo={onTo}
            moduleId={moduleId}
            modules={modules}
            onModule={(id) => (id ? runReview(id) : showAllModules())}
            onSubmit={() => runReview(moduleId)}
            onClear={clearReview}
            submitting={loading}
            disabled={!moduleId}
            fallbackTotal={fallbackTotal}
          />

          {loading && !data ? <p className="muted">Loading review…</p> : null}

          {embedded ? (
            <div className={`module-review-logistics${moduleId === 'camps' ? ' module-review-camps' : ''}`}>
              <Suspense fallback={<p className="muted">Loading…</p>}>{embedded()}</Suspense>
            </div>
          ) : null}

          {data && !isEmbeddedModule ? (
            <ReviewResults data={data} rangeLabel={reviewedRange} loading={loading} />
          ) : null}
        </OpsReviewSlotProvider>
      ) : null}
    </PageShell>
  );
}
