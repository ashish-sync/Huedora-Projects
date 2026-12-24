/**
 * Saves `body` shortly after the person stops changing it.
 * Returns the state to show ('saved' | 'saving' | 'failed') and `flush()`, which saves now and
 * resolves to true once everything is stored.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

// Long enough to group a few taps: many phones at one camp can share one internet address limit.
const WAIT_MS = 1200;

export function useAutoSave(body, save, enabled = true) {
  const json = JSON.stringify(body);
  const latest = useRef(json);
  const stored = useRef(json);
  const running = useRef(null);
  const saveRef = useRef(save);
  const [state, setState] = useState('saved');

  useEffect(() => {
    latest.current = json;
    saveRef.current = save;
  });

  const flush = useCallback(async () => {
    // One save at a time, so an older one can never land last.
    if (running.current) await running.current;
    if (latest.current === stored.current) return true;
    const sending = latest.current;
    setState('saving');
    running.current = saveRef.current(JSON.parse(sending)).then(
      () => { stored.current = sending; return true; },
      () => false,
    );
    const ok = await running.current;
    running.current = null;
    if (!ok) {
      setState('failed');
      return false;
    }
    if (latest.current !== stored.current) return flush();
    setState('saved');
    return true;
  }, []);

  useEffect(() => {
    if (!enabled || json === stored.current) return undefined;
    setState('saving');
    const timer = setTimeout(flush, WAIT_MS);
    return () => clearTimeout(timer);
  }, [json, enabled, flush]);

  // Save again by itself when the connection returns, and warn before leaving with unsaved entries.
  useEffect(() => {
    if (!enabled || state === 'saved') return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('online', flush);
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('online', flush);
      window.removeEventListener('beforeunload', warn);
    };
  }, [enabled, state, flush]);

  return { saveState: state, flush };
}
