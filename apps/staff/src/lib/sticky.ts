import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

// Work in progress on a job (ticks, photos already taken) is kept in the browser,
// so a refresh or a tab switch never makes the crew start again.

const web = Platform.OS === 'web' && typeof window !== 'undefined';
const MAX_AGE = 3 * 24 * 60 * 60 * 1000;

function read<T>(key: string | null): T | undefined {
  if (!web || !key) return undefined;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return undefined;
    const { v, at } = JSON.parse(raw) as { v: T; at: number };
    if (Date.now() - at > MAX_AGE) {
      window.localStorage.removeItem(key);
      return undefined;
    }
    return v;
  } catch {
    return undefined;
  }
}

function write<T>(key: string | null, v: T, empty: boolean) {
  if (!web || !key) return;
  try {
    if (empty) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify({ v, at: Date.now() }));
  } catch {
    /* storage full or blocked: keep it in memory only */
  }
}

function isEmpty(v: unknown) {
  if (v === null || v === undefined || v === '') return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object') return Object.values(v as object).every((x) => !x);
  return false;
}

/** Like useState, but remembered under `key` (null = not remembered yet). */
export function useSticky<T>(key: string | null, initial: T): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => read<T>(key) ?? initial);
  useEffect(() => {
    setValue(read<T>(key) ?? initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback(
    (next: T | ((prev: T) => T)) =>
      setValue((prev) => {
        const v = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        write(key, v, isEmpty(v));
        return v;
      }),
    [key],
  );
  return [value, set];
}
