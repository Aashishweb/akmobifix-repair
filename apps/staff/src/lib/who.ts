import { useEffect, useRef, useState } from 'react';

import { supabase } from './supabase';

// A browser keeps one login per app, shared by all of its tabs. When another tab
// signs out, or signs in as someone else, this tab follows. These helpers let the
// screen say so clearly instead of quietly showing a different person.

let actedHere = false;

/** Call right before this tab signs in (and with false if that fails), so it is not reported as a change from another tab. */
export function actingHere(on = true) {
  actedHere = on;
}

/** Sign out from this tab. */
export async function signOutHere() {
  actedHere = true;
  await supabase.auth.signOut();
}

export type WhoNotice = { kind: 'signed_out' | 'switched'; from: string | null } | null;

export function useWhoChanged(ready: boolean, uid: string | null, name: string | null) {
  const [notice, setNotice] = useState<WhoNotice>(null);
  const last = useRef<{ uid: string | null; name: string | null }>({ uid: null, name: null });

  useEffect(() => {
    if (name && uid && uid === last.current.uid) last.current.name = name;
  }, [name, uid]);

  useEffect(() => {
    if (!ready) return;
    const prev = last.current;
    if (uid === prev.uid) return;
    if (actedHere) {
      actedHere = false;
      setNotice(null);
      last.current = { uid, name: null };
      return;
    }
    if (!uid) {
      // Keep who it was, so a sign-in from another tab can say "switched from …".
      if (prev.uid) setNotice({ kind: 'signed_out', from: prev.name });
      return;
    }
    setNotice(prev.uid ? { kind: 'switched', from: prev.name } : null);
    last.current = { uid, name: null };
  }, [ready, uid]);

  return { notice, clearNotice: () => setNotice(null) };
}
