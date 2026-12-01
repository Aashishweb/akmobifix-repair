import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { alert } from '../components/dialog';
import { supabase } from './supabase';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const web = Platform.OS === 'web' && typeof window !== 'undefined';

let enabled: Promise<boolean> | null = null;
let problem: string | null = null;

/** This app's home on the site, e.g. https://aashishweb.github.io/akmobifix-repair/staff */
function appBase(): string {
  const m = window.location.pathname.match(/^(.*?\/(?:customer|staff|admin))(?=\/|$)/);
  return window.location.origin + (m ? m[1] : '');
}

function take(k: string): string | null {
  try {
    const v = sessionStorage.getItem(k);
    sessionStorage.removeItem(k);
    return v;
  } catch {
    return null;
  }
}

// Google sends people to google.html, which keeps the one-time code here and comes back to the app.
// Trade the code for a login. The address bar never shows it.
if (web) {
  const code = take('akr-google-code');
  problem = take('akr-google-error');
  if (code) {
    supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
      if (error) {
        problem = error.message;
        showProblem();
      }
    });
  }
}

/** True once Google sign-in is switched on in Supabase (the button stays hidden until then). */
export function googleEnabled(): Promise<boolean> {
  if (!web || !url || !key) return Promise.resolve(false);
  enabled ??= fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => Boolean(j?.external?.google))
    .catch(() => false);
  return enabled;
}

export function useGoogleEnabled(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    googleEnabled().then(setOn);
  }, []);
  return on;
}

/** Sends the person to Google, then back to `returnTo` (a full address on this site; defaults to this page). */
export async function signInWithGoogle(returnTo?: string) {
  if (!web) return;
  try {
    sessionStorage.setItem('akr-google-next', returnTo ?? window.location.href.split('#')[0]);
  } catch {
    /* private mode: comes back to the app's home */
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${appBase()}/google.html`, queryParams: { prompt: 'select_account' } },
  });
  if (error) alert('Could not open Google sign-in', error.message);
}

function showProblem() {
  if (!problem) return;
  alert(
    'Google sign-in did not finish',
    /denied|cancel/i.test(problem) ? 'You closed the Google screen. Try again when ready.' : problem.replace(/\+/g, ' '),
  );
  problem = null;
}

/** Explains a cancelled or failed Google sign-in. Call once from the root layout. */
export function useGoogleReturn() {
  useEffect(() => {
    showProblem();
  }, []);
}
