import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { weatherApi } from './weatherApi.js';

/** Weather changes slowly: look again every 15 minutes while the page is open. */
const POLL_MS = 15 * 60 * 1000;
/** Some forecasts were still loading on the server: look again once, shortly. */
const RETRY_MS = 12_000;

/**
 * Forecasts for the camps in a date range, by camp id. Loads apart from the camp list, so a
 * slow or missing forecast never holds the list up.
 */
export function useCampForecasts({ dateFrom, dateTo, enabled = true }) {
  const [state, setState] = useState({ loading: enabled, data: null, failed: false });
  const abortRef = useRef(null);

  const refresh = useCallback(async () => {
    abortRef.current?.abort();
    if (!enabled) return;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await weatherApi.camps({ dateFrom, dateTo }, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setState({ loading: false, data: res?.data || null, failed: false });
    } catch {
      if (controller.signal.aborted) return;
      // Keep the last good forecasts.
      setState((prev) => ({ loading: false, data: prev.data, failed: true }));
    }
  }, [dateFrom, dateTo, enabled]);

  useEffect(() => {
    setState({ loading: enabled, data: null, failed: false });
    refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden) refresh();
    }, POLL_MS);
    return () => {
      window.clearInterval(timer);
      abortRef.current?.abort();
    };
  }, [enabled, refresh]);

  const rows = state.data?.rows;
  const partial = useMemo(() => Boolean(rows?.some((r) => r.weather?.status === 'loading')), [rows]);
  useEffect(() => {
    if (!partial) return undefined;
    const timer = window.setTimeout(refresh, RETRY_MS);
    return () => window.clearTimeout(timer);
  }, [partial, refresh]);

  const byId = useMemo(() => new Map((rows || []).map((r) => [String(r._id), r.weather])), [rows]);
  const { loading, failed, data } = state;
  return useMemo(
    () => ({
      byId,
      loading,
      failed,
      configured: data?.configured !== false,
      forecastDays: data?.forecastDays || 3,
      refresh,
    }),
    [byId, loading, failed, data, refresh],
  );
}
