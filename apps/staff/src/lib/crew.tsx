import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { supabase } from './supabase';
import { useWhoChanged, type WhoNotice } from './who';

export type CrewRole = 'technician' | 'rider' | 'camera';
export interface Crew { user_id: string; name: string; phone: string | null; role: CrewRole; active: boolean }

interface CrewState {
  loading: boolean;
  session: Session | null;
  crew: Crew | null;
  reload: () => void;
  /** Set when another tab of this browser signed out or signed in as someone else. */
  notice: WhoNotice;
  clearNotice: () => void;
}

const Ctx = createContext<CrewState | null>(null);

export function CrewProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [crew, setCrew] = useState<Crew | null>(null);
  // Whose crew row is loaded. Loading is only shown when the person changes, never on
  // the quiet session refresh the browser does each time the tab comes back into view.
  const [crewFor, setCrewFor] = useState<string | null>(null);
  const [n, setN] = useState(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = session?.user.id ?? null;
  const { notice, clearNotice } = useWhoChanged(ready, uid, crewFor === uid ? crew?.name ?? null : null);

  useEffect(() => {
    if (!ready) return;
    if (!uid) {
      setCrew(null);
      setCrewFor(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from('repair_crew').select('*').eq('user_id', uid).maybeSingle();
      if (cancelled) return;
      setCrew(data && data.active ? (data as Crew) : null);
      setCrewFor(uid);
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, ready, n]);

  const loading = !ready || (uid !== null && crewFor !== uid);
  return (
    <Ctx.Provider value={{ loading, session, crew: crewFor === uid ? crew : null, reload: () => setN((x) => x + 1), notice, clearNotice }}>
      {children}
    </Ctx.Provider>
  );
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
