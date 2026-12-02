import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from './supabase';
import { useWhoChanged, type WhoNotice } from './who';

interface AuthState {
  loading: boolean;
  session: Session | null;
  /** null = signed in but not on the admins list */
  admin: { name: string; role: 'owner' | 'manager' } | null;
  /** Set when another tab of this browser signed out or signed in as someone else. */
  notice: WhoNotice;
  clearNotice: () => void;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [admin, setAdmin] = useState<AuthState['admin']>(null);
  // Whose admin row is loaded. Loading is only shown when the person changes, never on
  // the quiet session refresh the browser does each time the tab comes back into view.
  const [adminFor, setAdminFor] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = session?.user.id ?? null;
  const { notice, clearNotice } = useWhoChanged(ready, uid, adminFor === uid ? admin?.name ?? null : null);

  useEffect(() => {
    if (!ready) return;
    if (!uid) {
      setAdmin(null);
      setAdminFor(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from('admins').select('name, role').eq('user_id', uid).maybeSingle();
      if (cancelled) return;
      setAdmin((data as AuthState['admin']) ?? null);
      setAdminFor(uid);
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, ready]);

  const loading = !ready || (uid !== null && adminFor !== uid);
  return (
    <Ctx.Provider value={{ loading, session, admin: adminFor === uid ? admin : null, notice, clearNotice }}>{children}</Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be inside AuthProvider');
  return c;
}
