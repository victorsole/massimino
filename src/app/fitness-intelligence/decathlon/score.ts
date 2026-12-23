'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { EVENT_IDS, type EventId, type Medal } from './rounds';

/** The medals stay on this device; nothing is sent anywhere. */
const KEY = 'massimino_decathlon';
export type Medals = Partial<Record<EventId, Medal>>;
const WORTH: Record<Medal, number> = { gold: 3, silver: 2, bronze: 1 };
const NONE: Medals = {};

let text: string | null = null;
let medals: Medals = NONE;
const listeners = new Set<() => void>();

export function parseMedals(stored: string | null): Medals {
  try {
    const data = JSON.parse(stored ?? '{}') as Record<string, unknown>;
    return Object.fromEntries(EVENT_IDS.filter((id) => (data?.[id] as string) in WORTH).map((id) => [id, data[id]])) as Medals;
  } catch {
    return NONE;
  }
}

export const better = (old: Medal | undefined, now: Medal | null): Medal | undefined => (now && (!old || WORTH[now] > WORTH[old]) ? now : old);

function read(): Medals {
  let stored: string | null = text;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    // Private windows may refuse storage: the medals then last until the page closes
  }
  if (stored !== text) {
    text = stored;
    medals = parseMedals(stored);
  }
  return medals;
}

function write(next: Medals) {
  medals = next;
  text = JSON.stringify(next);
  try {
    localStorage.setItem(KEY, text);
  } catch {
    // See read()
  }
  listeners.forEach((tell) => tell());
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  window.addEventListener('storage', tell);
  return () => {
    listeners.delete(tell);
    window.removeEventListener('storage', tell);
  };
};

export function useMedals() {
  const won = useSyncExternalStore(subscribe, read, () => NONE);
  const win = useCallback((id: EventId, medal: Medal | null) => {
    const best = better(read()[id], medal);
    if (best && best !== read()[id]) write({ ...read(), [id]: best });
  }, []);
  const reset = useCallback(() => write({}), []);
  return { won, win, reset };
}
