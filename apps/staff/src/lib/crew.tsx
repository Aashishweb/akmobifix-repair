import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from './supabase';

export type CrewRole = 'technician' | 'rider' | 'camera';
export interface Crew { user_id: string; name: string; phone: string | null; role: CrewRole; active: boolean }

interface CrewState {
  loading: boolean;
  session: Session | null;
  crew: Crew | null;
  reload: () => void;
}

const Ctx = createContext<CrewState | null>(null);

export function CrewProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [crew, setCrew] = useState<Crew | null>(null);
  const [loading, setLoading] = useState(true);
  const [n, setN] = useState(0);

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
        setCrew(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      const { data } = await supabase.from('repair_crew').select('*').eq('user_id', session.user.id).maybeSingle();
      if (cancelled) return;
      setCrew(data && data.active ? (data as Crew) : null);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [session, ready, n]);

  return <Ctx.Provider value={{ loading: loading || !ready, session, crew, reload: () => setN((x) => x + 1) }}>{children}</Ctx.Provider>;
}

export function useCrew() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCrew must be inside CrewProvider');
  return c;
}

export const ROLE_LABEL: Record<CrewRole, string> = {
  technician: 'Technician',
  rider: 'Pickup and delivery',
  camera: 'Bench camera',
};
