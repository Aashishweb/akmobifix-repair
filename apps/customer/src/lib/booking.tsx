import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

/** What the customer has chosen so far, kept while they go through the booking steps. */
export interface Draft {
  modelId: number | null;
  modelText: string;
  issues: number[];
  grades: Record<number, string>; // issue id -> grade code
  description: string;
  photoPaths: string[];
  condition: Record<string, boolean>;
  diagnosis: Record<string, string>;
}

const empty: Draft = {
  modelId: null,
  modelText: '',
  issues: [],
  grades: {},
  description: '',
  photoPaths: [],
  condition: {},
  diagnosis: {},
};

const Ctx = createContext<{ draft: Draft; update: (patch: Partial<Draft>) => void; reset: () => void } | null>(null);

// On the website, Google sign-in leaves the page and comes back. Keep the half-done booking for this tab.
const SAVED = 'akr-booking-draft';
function loadSaved(): Draft {
  try {
    const raw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(SAVED) : null;
    return raw ? { ...empty, ...JSON.parse(raw) } : empty;
  } catch {
    return empty;
  }
}

export function BookingProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<Draft>(loadSaved);
  useEffect(() => {
    try {
      if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(SAVED, JSON.stringify(draft));
    } catch {
      /* private mode: nothing to keep */
    }
  }, [draft]);
  const value = useMemo(
    () => ({
      draft,
      update: (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch })),
      reset: () => setDraft(empty),
    }),
    [draft],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBooking() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useBooking must be inside BookingProvider');
  return c;
}

export const CONDITION_CHECKS: { key: string; label: string }[] = [
  { key: 'dents', label: 'Dents on the body' },
  { key: 'chrome_scratch', label: 'Scratches on the chrome / frame' },
  { key: 'back_cracked', label: 'Back panel cracked' },
  { key: 'display_lines', label: 'Lines or spots already on the display' },
  { key: 'repaired_before', label: 'Repaired before somewhere else' },
  { key: 'not_switching_on', label: 'Phone does not switch on' },
];
