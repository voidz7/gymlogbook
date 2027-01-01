import type { Session } from '../types.ts';

type Ordered = Pick<Session, 'date' | 'startedAt' | 'createdAt'>;
/** Oldest first. Date wins, so a past workout logged today still sorts where it belongs. */
export const compareSessions = (a: Ordered, b: Ordered): number =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : (a.startedAt ?? a.createdAt) - (b.startedAt ?? b.createdAt);

/** Where in the split the next workout falls. Sessions outside the split don't move the sequence. */
export const nextSplitIndex = (split: string[], sessions: Session[]): number | null => {
  if (!split.length) return null;
  const done = sessions.filter((s) => s.status === 'completed').sort(compareSessions).reverse();
  for (const s of done) {
    if (!s.routineId) continue;
    // The stored position tells apart repeats, as in Upper, Lower, Upper, Full Body.
    const at = s.splitIndex !== null && split[s.splitIndex] === s.routineId ? s.splitIndex : split.indexOf(s.routineId);
    if (at >= 0) return (at + 1) % split.length;
  }
  return 0;
};

/** Position to record when a routine is started: the next place it occurs at or after the expected one. */
export const splitIndexFor = (split: string[], routineId: string, expected: number | null): number | null => {
  for (let i = 0; i < split.length; i++) {
    const at = ((expected ?? 0) + i) % split.length;
    if (split[at] === routineId) return at;
  }
  return null;
};
