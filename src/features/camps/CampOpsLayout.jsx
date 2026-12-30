import { useMemo, useRef } from 'react';
import { Link, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { CampManageHeaderActions } from './components/CampManageHeaderActions.jsx';
import { CampRecoveryHeaderActions } from './components/CampRecoveryHeaderActions.jsx';
import { CampCreateModeSelect } from './components/CampCreateModeSelect.jsx';
import { CampWorkingStageSelect } from './components/CampWorkingStageSelect.jsx';
import { CampRecoveryActionsProvider } from './CampRecoveryActionsContext.jsx';
import { CampWorkingStageProvider, useCampWorkingStage } from './CampWorkingStageContext.jsx';
import { useCampOpsAuth } from './useCampOpsAuth.js';
import PageShell, { Breadcrumbs, usePageTitle } from '../../components/ui/PageShell.jsx';
import ModuleSubNav from '../../components/ui/ModuleSubNav.jsx';
import AppErrorBoundary from '../../components/AppErrorBoundary.jsx';
import { MODULE, MODULE_BLURB, NAV } from '../../shared/labels.js';
import { readOpsReviewReturnTo } from '../dashboards/opsReviewReturn.js';
import { useSuppressBrowserAutofill } from '../../shared/suppressBrowserAutofill.js';
import './campOps.css';
import './campOps.theme.css';
import '../../styles/components/search-field.css';

const pageTitles = {
  '/camp-one/manage': { title: NAV.CAMP_MANAGE, subtitle: 'Review, approve, execute, and manage camps' },
  '/camp-one/recovery': { title: NAV.CAMP_RECOVERY, subtitle: 'Search, export, and restore soft-deleted camps' },
  '/camp-one/repairs': { title: NAV.CAMP_REPAIRS, subtitle: 'Camps corrected by the system, and camps left for staff' },
  '/camp-one/feedback': { title: NAV.CAMP_FEEDBACK, subtitle: 'Ratings given by clients after each camp' },
  '/camp-one/doctor-consents': { title: NAV.CAMP_DOCTOR_CONSENTS, subtitle: 'Doctors who agreed to camps, with number, state and date' },
  '/camp-one/communications/paste': { title: NAV.CAMP_CREATE, subtitle: 'Paste camp details, extract fields, and create camps' },
  '/camp-one/communications/email': { title: NAV.CAMP_CREATE, subtitle: 'Review inbox, extract camps, and manage email rules' },
  '/camp-one/communications/upload': { title: NAV.CAMP_CREATE, subtitle: 'Upload CSV, map columns, and import camps' },
  '/camp-one/communications/download': { title: NAV.CAMP_CREATE, subtitle: 'Download camp exports and sample import templates' },
};

function getPageMeta(pathname, mayEdit) {
  if (pathname.endsWith('/edit')) {
    if (!mayEdit) return { title: 'View Camp', subtitle: 'Camp details, for reading only' };
    return { title: 'Edit Camp', subtitle: 'Correct camp details and save until execution' };
  }
  if (pathname === '/camp-one/manage/new') {
    return { title: 'Create Camp', subtitle: 'Add a new camp manually' };
  }
  return pageTitles[pathname] || { title: MODULE.CAMP_MANAGEMENT, subtitle: MODULE_BLURB.CAMP_MANAGEMENT };
}

function isCampsListRoute(pathname) {
  return pathname === '/camp-one/manage';
}

function isCreateCampsRoute(pathname) {
  return pathname.startsWith('/camp-one/communications');
}

function isRecoveryRoute(pathname) {
  return pathname === '/camp-one/recovery';
}

function CampOpsLayoutBody({
  breadcrumbs,
  meta,
  showCampToolbar,
  showRecoveryToolbar,
  showExportToolbar,
  showStageSelect,
  showCreateModeSelect,
  navItems,
  showSubtitle,
  showSectionTitle,
}) {
  const { workingStage } = useCampWorkingStage();
  usePageTitle(meta.title);
  const campRootRef = useRef(null);
  useSuppressBrowserAutofill(campRootRef);
  const isRequestStage = workingStage === 'request';
  const showRequestToolbar = showCampToolbar && isRequestStage;
  const showHeaderActions = showStageSelect || showRequestToolbar || showCreateModeSelect || showRecoveryToolbar || showExportToolbar;

  return (
    <div ref={campRootRef} className="camp-ops-root module-shell logistics-shell" data-suppress-autofill="true">
      <PageShell
        hideChrome
        bare
        className="camp-ops-page-shell"
      >
        <header className={`camp-ops-strip${showExportToolbar ? ' is-export-only' : ''}`}>
          <div className="camp-ops-strip__main">
            <div className="camp-ops-strip__nav">
              <Breadcrumbs items={breadcrumbs} />
            </div>
            <div className="camp-ops-strip__headline">
              <div className="camp-ops-strip__title-block">
                <h1 className="topbar-title">
                  {showSectionTitle ? meta.title : (
                    <>
                      {MODULE.CAMP_MANAGEMENT}
                      <span className="sr-only">{`: ${meta.title}`}</span>
                    </>
                  )}
                </h1>
                {showSubtitle && (
                  <p className="muted topbar-desc camp-ops-strip__desc">{meta.subtitle}</p>
                )}
              </div>
              {showHeaderActions ? (
                <div className="camp-ops-strip__actions">
                  <div className="camp-ops-header-actions">
                    {showRequestToolbar ? <CampManageHeaderActions /> : null}
                    {showRecoveryToolbar ? <CampRecoveryHeaderActions /> : null}
                    {showExportToolbar ? <CampRecoveryHeaderActions exportOnly /> : null}
                    {showCreateModeSelect ? <CampCreateModeSelect compact /> : null}
                    {showStageSelect ? <CampWorkingStageSelect compact /> : null}
                  </div>
                </div>
              ) : null}
            </div>
            {navItems.length > 0 && (
              <ModuleSubNav
                variant="segmented"
                ariaLabel={`${MODULE.CAMP_MANAGEMENT} sections`}
                items={navItems}
              />
            )}
          </div>
        </header>
        <div className="camp-ops-page-content">
          <AppErrorBoundary title="Camp One failed">
            <Outlet />
          </AppErrorBoundary>
        </div>
      </PageShell>
    </div>
  );
}

export default function CampOpsLayout() {
  const { hasPermission, canRecoverCamps, canSeeDoctorConsents, canSeeClientFeedback, canSeeCampRepairs, canAccessCampModule } = useCampOpsAuth();
  const location = useLocation();
  const { pathname } = location;
  const [searchParams] = useSearchParams();
  const returnTo = readOpsReviewReturnTo(searchParams, location.state);
  const initialStage = searchParams.get('stage') || '';
  const meta = getPageMeta(pathname, hasPermission('camps:update'));
  const isCampsList = isCampsListRoute(pathname);
  const isRecovery = isRecoveryRoute(pathname);
  const isCreateCamps = isCreateCampsRoute(pathname);
  const canManageRecovery = Boolean(canRecoverCamps?.());
  const showConsentsTab = Boolean(canSeeDoctorConsents?.());
  const showFeedbackTab = Boolean(canSeeClientFeedback?.());
  const isDoctorConsents = pathname === '/camp-one/doctor-consents';
  const showRepairsTab = Boolean(canSeeCampRepairs?.());
  const isRepairs = pathname === '/camp-one/repairs';
  const isFeedback = pathname === '/camp-one/feedback';
  const showCampToolbar = isCampsList;
  const showRecoveryToolbar = isRecovery && canManageRecovery;
  const showExportToolbar = (isFeedback && showFeedbackTab) || (isDoctorConsents && showConsentsTab) || (isRepairs && showRepairsTab);
  const showStageSelect = !isCreateCamps && !isRecovery && !isDoctorConsents && !isFeedback && !isRepairs;
  const showCreateModeSelect = isCreateCamps;
  // List screens carry the module name (the active tab names the section); Create/Edit forms name the task.
  const showSectionTitle = !isCampsList && !isRecovery && !isCreateCamps && !isDoctorConsents && !isFeedback && !isRepairs;
  const manageListTo = returnTo
    ? `/camp-one/manage?returnTo=${encodeURIComponent(returnTo)}`
    : '/camp-one/manage';

  const allowed = Boolean(canAccessCampModule?.())
    || hasPermission('camps:read')
    || hasPermission('camps:create')
    || hasPermission('camps:approve')
    || hasPermission('camps:request');

  const breadcrumbs = useMemo(() => {
    const items = [
      { to: '/', label: MODULE.HOME },
    ];
    if (returnTo) {
      items.push({ to: returnTo, label: MODULE.DASHBOARD });
    }
    items.push({ to: manageListTo, label: MODULE.CAMP_MANAGEMENT });
    if (isCampsList) {
      items.push({ label: NAV.CAMP_MANAGE });
    } else if (isRecovery) {
      items.push({ label: NAV.CAMP_RECOVERY });
    } else if (isCreateCamps) {
      items.push({ label: NAV.CAMP_CREATE });
    } else if (meta.title) {
      items.push({ label: meta.title });
    }
    return items;
  }, [meta.title, returnTo, manageListTo, isCampsList, isRecovery, isCreateCamps]);

  const navItems = useMemo(() => {
    const items = [
      {
        to: '/camp-one/communications',
        end: false,
        label: NAV.CAMP_CREATE,
        show: hasPermission('communications:read'),
      },
      {
        // View only: downloads normally sit under Create Camps, which needs Edit.
        to: '/camp-one/communications/download',
        end: false,
        label: NAV.CAMP_CREATE_DOWNLOAD,
        show: hasPermission('camps:read') && !hasPermission('communications:read'),
      },
      { to: '/camp-one/manage', end: false, label: NAV.CAMP_MANAGE, show: hasPermission('camps:read') },
      {
        to: '/camp-one/recovery',
        end: true,
        label: NAV.CAMP_RECOVERY,
        show: canManageRecovery,
      },
      { to: '/camp-one/feedback', end: true, label: NAV.CAMP_FEEDBACK, show: showFeedbackTab },
      { to: '/camp-one/doctor-consents', end: true, label: NAV.CAMP_DOCTOR_CONSENTS, show: showConsentsTab },
      { to: '/camp-one/repairs', end: true, label: NAV.CAMP_REPAIRS, show: showRepairsTab },
    ];
    return items.filter((item) => item.show);
  }, [hasPermission, canManageRecovery, showConsentsTab, showFeedbackTab, showRepairsTab]);

  if (!allowed) {
    return (
      <div className="camp-ops-root module-shell logistics-shell">
        <PageShell
          bare
          breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: MODULE.CAMP_MANAGEMENT }]}
          title={MODULE.CAMP_MANAGEMENT}
        >
          <p className="muted">You do not have access to {MODULE.CAMP_MANAGEMENT}.</p>
          <Link to="/" className="btn secondary">Back to Home</Link>
        </PageShell>
      </div>
    );
  }

  return (
    <CampWorkingStageProvider initialStage={initialStage}>
      <CampRecoveryActionsProvider>
        <CampOpsLayoutBody
          breadcrumbs={breadcrumbs}
          meta={meta}
          showCampToolbar={showCampToolbar}
          showRecoveryToolbar={showRecoveryToolbar}
          showExportToolbar={showExportToolbar}
          showStageSelect={showStageSelect}
          showCreateModeSelect={showCreateModeSelect}
          navItems={navItems}
          showSubtitle={showSectionTitle && Boolean(meta.subtitle)}
          showSectionTitle={showSectionTitle}
        />
      </CampRecoveryActionsProvider>
    </CampWorkingStageProvider>
  );
}
