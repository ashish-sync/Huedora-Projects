import { Suspense, lazy } from 'react';
import { useZen } from '../ZenContext.jsx';

const LazyZenDrawer = lazy(() => import('./ZenDrawer.jsx'));

/**
 * Lazy-loading boundary for ZenDrawer: bundle is fetched only after Zen opens for the first time.
 */
export default function ZenDrawerHost() {
  const { hasOpened } = useZen();
  if (!hasOpened) return null;

  return (
    <Suspense fallback={null}>
      <LazyZenDrawer />
    </Suspense>
  );
}
