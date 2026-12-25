import { SearchX } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import PageShell, { EmptyState } from '../../components/ui/PageShell.jsx';
import { MODULE } from '../../shared/labels.js';
import { CAMP_PATH } from '../../shared/moduleRoutes.js';

/** Signed-in address that matches no screen: say so and offer a way back. */
export default function NotFoundPage() {
  const { pathname } = useLocation();
  return (
    <PageShell
      breadcrumbs={[{ to: '/', label: MODULE.HOME }, { label: 'Page not found' }]}
      title="Page not found"
    >
      <EmptyState
        icon={SearchX}
        title="There is no page at this address"
        description={`Check the address for a typing mistake: ${pathname}. The page may also have moved.`}
        action={(
          <>
            <Link className="btn" to="/">Go to Home</Link>
            <Link className="btn secondary" to={CAMP_PATH.MANAGE}>Open Camp One</Link>
          </>
        )}
      />
    </PageShell>
  );
}
