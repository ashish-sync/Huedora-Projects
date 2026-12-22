import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CloudSun, MapPinCheck } from 'lucide-react';
import PageShell from '../../components/ui/PageShell.jsx';
import { MODULE } from '../../shared/labels.js';
import { MODULE_PATH } from '../../shared/moduleRoutes.js';
import CampMonitoringPage from '../camps/monitoring/CampMonitoringPage.jsx';
import '../camps/campOps.css';
import '../camps/campOps.theme.css';
import '../../styles/components/search-field.css';
import '../weather/weather.css';
import './sabTheek.css';

const WeatherWatchPanel = lazy(() => import('../weather/WeatherWatchPanel.jsx'));

const VIEWS = [
  { key: 'today', label: 'Today’s Camps', icon: MapPinCheck },
  { key: 'weather', label: 'Weather Watch', icon: CloudSun },
];

/**
 * Header-opened Sab Theek? surface: same-day camp monitoring, and Weather Watch for
 * upcoming camps (?view=weather).
 */
export default function SabTheekPage() {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'weather' ? 'weather' : 'today';

  function pick(next) {
    const nextParams = new URLSearchParams(params);
    if (next === 'today') nextParams.delete('view');
    else nextParams.set('view', next);
    setParams(nextParams, { replace: true });
  }

  return (
    <div className="camp-ops-root module-shell logistics-shell sab-theek-root">
      <PageShell
        bare
        className="sab-theek-shell"
        breadcrumbs={[
          { to: MODULE_PATH.HOME, label: MODULE.HOME },
          { label: MODULE.SAB_THEEK },
        ]}
      >
        <div className="sab-theek-views" role="tablist" aria-label="Sab Theek views">
          {VIEWS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`sab-theek-tab-${key}`}
              aria-selected={view === key}
              aria-controls={`sab-theek-panel-${key}`}
              className={`sab-theek-views__tab${view === key ? ' is-active' : ''}`}
              onClick={() => pick(key)}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <div role="tabpanel" id={`sab-theek-panel-${view}`} aria-labelledby={`sab-theek-tab-${view}`}>
          {view === 'weather' ? (
            <Suspense fallback={<p className="muted">Loading Weather Watch…</p>}>
              <WeatherWatchPanel />
            </Suspense>
          ) : (
            <CampMonitoringPage />
          )}
        </div>
      </PageShell>
    </div>
  );
}
