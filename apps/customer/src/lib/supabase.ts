import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key);

// The publishable key is safe to ship in the app: the database rules decide who sees what.
// All three web apps live on the same site (aashishweb.github.io), so they share one browser storage.
// Each app keeps its login under its own key, so signing in on one app never signs you in on another.
const STORAGE_KEY = 'akr-customer-auth';

// Older builds kept one shared login for all three apps. Drop it so nobody is left signed in as someone else.
if (url) {
  const ref = url.replace(/^https?:\/\//, '').split('.')[0];
  AsyncStorage.removeItem(`sb-${ref}-auth-token`).catch(() => {});
}

export const supabase = createClient(url ?? 'https://not-configured.invalid', key ?? 'not-configured', {
  auth: {
    storage: AsyncStorage,
    storageKey: STORAGE_KEY,
    autoRefreshToken: true,
    persistSession: true,
    // Google sign-in comes back with a one-time code; lib/google.ts trades it for a login.
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});

/** Private bucket for damage photos, pickup photos and the live bench camera. */
export const MEDIA_BUCKET = 'repair-media';

/** A short-lived link to a private photo. */
export async function mediaUrl(path: string, seconds = 600): Promise<string | null> {
  const { data } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}

/** Turns a Supabase error into a short message for an alert. */
export function errorText(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return String(e);
}
