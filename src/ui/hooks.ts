import { useLiveQuery } from 'dexie-react-hooks';
import { useSyncExternalStore } from 'react';
import type { RangeKey } from '../calc/dates.ts';
import { db } from '../db/db.ts';

/* Hash routes (#/history) never reach the server, so refreshing works on GitHub Pages. */
const read = () => location.hash.replace(/^#/, '') || '/';
const onHash = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export const useRoute = (): string[] => useSyncExternalStore(onHash, read).split('/').filter(Boolean).map(decodeURIComponent);
export const go = (path: string, replace = false) => { if (replace) location.replace(`#${path}`); else location.hash = path; };

export const useSettings = () => useLiveQuery(() => db.settings.get('main'));
export const useSessions = () => useLiveQuery(() => db.sessions.toArray());
export const useExercises = () => useLiveQuery(async () => (await db.exercises.toArray()).sort((a, b) => a.name.localeCompare(b.name)));
export const useRoutines = () => useLiveQuery(() => db.routines.toArray());
/** undefined while loading, null when there is no workout in progress. */
export const useActive = () => useLiveQuery(async () => (await db.sessions.where('status').equals('active').first()) ?? null);

const store = <T,>(value: T) => {
  const subs = new Set<() => void>();
  const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };
  return { get: () => value, set: (v: T) => { value = v; subs.forEach((f) => f()); }, use: () => useSyncExternalStore(subscribe, () => value) };
};
/** Kept while moving between progress screens. */
export const rangeStore = store<RangeKey>('12w');
export const progressTab = store<'muscles' | 'exercises'>('muscles');
export const updateReady = store(false);
