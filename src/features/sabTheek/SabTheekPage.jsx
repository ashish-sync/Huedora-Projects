import PageShell from '../../components/ui/PageShell.jsx';
import { MODULE } from '../../shared/labels.js';
import { MODULE_PATH } from '../../shared/moduleRoutes.js';
import CampMonitoringPage from '../camps/monitoring/CampMonitoringPage.jsx';
import '../camps/campOps.css';
import '../camps/campOps.theme.css';
import '../../styles/components/search-field.css';
import './sabTheek.css';

/**
 * Header-opened Sab Theek? surface — same-day camp monitoring register.
 */
export default function SabTheekPage() {
  return (
    <div className="camp-ops-root module-shell logistics-shell sab-theek-root">
      <PageShell
        bare
        className="sab-theek-shell"
        breadcrumbs={[
          { to: MODULE_PATH.HOME, label: MODULE.HOME },
          { label: MODULE.SAB_THEEK },
        ]}
        title={MODULE.SAB_THEEK}
        description="Today's camps: who has arrived, on time, with a selfie at the right place."
      >
        <CampMonitoringPage />
      </PageShell>
    </div>
  );
}
