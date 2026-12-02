import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { supabase } from './supabase';

// Last result of each screen's load, kept for this app session. Coming back to
// a screen shows it straight away and refreshes quietly in the background.
const cache = new Map<string, unknown>();
// Forget it when the person changes (not on the quiet session refresh each time the tab comes back).
let cacheFor: string | null | undefined;
supabase.auth.onAuthStateChange((_event, session) => {
  const uid = session?.user.id ?? null;
  if (cacheFor !== undefined && uid !== cacheFor) cache.clear();
  cacheFor = uid;
});

/**
 * Loads data each time the screen comes into view.
 * Pass `cacheKey` (a short unique name for the call site) to show the last
 * result instantly while the fresh one loads.
 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[] = [], cacheKey?: string) {
  const key = cacheKey ? cacheKey + ':' + JSON.stringify(deps) : null;
  const [data, setData] = useState<T | null>(() => (key && cache.has(key) ? (cache.get(key) as T) : null));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(data === null);
  const lastKey = useRef(key);
  const seq = useRef(0);

  // New deps: show what we have for them (or nothing) instead of the old screen's data.
  useEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    if (key) setData(cache.has(key) ? (cache.get(key) as T) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const run = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const result = await load();
      if (mine !== seq.current) return; // a newer load started; drop this one
      if (key) cache.set(key, result);
      setData(result);
      setError(null);
    } catch (e) {
      if (mine !== seq.current) return;
      setError(e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : String(e));
    } finally {
      if (mine === seq.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useFocusEffect(
    useCallback(() => {
      run();
    }, [run]),
  );

  // Pull-to-refresh spinner: only when the person pulls, not on quiet refreshes.
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await run();
    setRefreshing(false);
  }, [run]);

  return { data, error, loading, reload: run, refreshing, refresh };
}

/** Throws the Supabase error if there is one, else returns data. */
export function must<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data as T;
}
