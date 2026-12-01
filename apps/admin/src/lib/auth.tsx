import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from './supabase';

interface AuthState {
  loading: boolean;
  session: Session | null;
  /** null = signed in but not on the admins list */
  admin: { name: string; role: 'owner' | 'manager' } | null;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [admin, setAdmin] = useState<AuthState['admin']>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (async () => {
      if (!session) {
        setAdmin(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      const { data } = await supabase.from('admins').select('name, role').eq('user_id', session.user.id).maybeSingle();
      if (cancelled) return;
      setAdmin((data as AuthState['admin']) ?? null);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [session, ready]);

  return <Ctx.Provider value={{ loading: loading || !ready, session, admin }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be inside AuthProvider');
  return c;
}
