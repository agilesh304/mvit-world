import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { DistrictZone } from '../world/layout';
import { COPY, type Copy, type Vibe } from './dictionary';

const KEY = 'mvit_world_vibe';
const isVibe = (v: unknown): v is Vibe => v === 'general' || v === 'local';

/** `?vibe=local` wins over the saved choice, so a link can open in either voice */
export function initialVibe(): Vibe {
  if (typeof window === 'undefined') return 'general';
  const asked = new URLSearchParams(window.location.search).get('vibe');
  if (isVibe(asked)) return asked;
  try {
    const saved = window.localStorage.getItem(KEY);
    return isVibe(saved) ? saved : 'general';
  } catch {
    return 'general';
  }
}

interface VibeValue {
  vibe: Vibe;
  copy: Copy;
  setVibe: (vibe: Vibe) => void;
}

const VibeContext = createContext<VibeValue>({ vibe: 'general', copy: COPY.general, setVibe: () => {} });

export const VibeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [vibe, set] = useState<Vibe>(initialVibe);
  const setVibe = useCallback((next: Vibe) => {
    set(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // private browsing: the choice lasts for this visit
    }
  }, []);
  const value = useMemo(() => ({ vibe, copy: COPY[vibe], setVibe }), [vibe, setVibe]);
  return <VibeContext.Provider value={value}>{children}</VibeContext.Provider>;
};

export const useVibe = (): VibeValue => useContext(VibeContext);
export const useCopy = (): Copy => useContext(VibeContext).copy;

export const placeLabel = (copy: Copy, zone: DistrictZone): string => copy.places[zone.id].label ?? zone.label;
