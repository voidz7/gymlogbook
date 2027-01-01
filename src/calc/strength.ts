import { isUnilateralSet, type Effort, type LoadType, type SessionExercise, type SetEntry } from '../types.ts';

type SnapshotKind = Pick<SessionExercise, 'loadType'>;

/** Estimated strength = load × (1 + (reps + RIR) / 30). Missing RIR counts as 0; "4+" counts as 4. */
export const estimateStrength = (load: number, reps: number, rir: number | null): number =>
  load * (1 + (reps + Math.min(rir ?? 0, 4)) / 30);

/** The load actually moved. Blank added weight on a bodyweight exercise means bodyweight only. */
export const setLoad = (weight: number | null, loadType: LoadType, bodyweight: number): number | null =>
  loadType === 'bodyweight' ? bodyweight + (weight ?? 0) : weight;

const hasReps = (e: Effort) => e.reps !== null && e.reps > 0;

/** A set counts only when it has a load and at least one rep (on both sides, if unilateral). */
export const isSetComplete = (set: SetEntry, { loadType }: SnapshotKind): boolean =>
  (loadType === 'bodyweight' || set.weight !== null) &&
  (isUnilateralSet(set) ? hasReps(set.left) && hasReps(set.right) : hasReps(set));

/** True when anything at all has been typed or tapped. */
export const isSetTouched = (set: SetEntry): boolean =>
  set.weight !== null || (isUnilateralSet(set) ? [set.left, set.right] : [set]).some((e) => e.reps !== null || e.rir !== null);

export const isRirMissing = (set: SetEntry): boolean =>
  isUnilateralSet(set) ? set.left.rir === null || set.right.rir === null : set.rir === null;

export interface SetScore { score: number; left: number | null; right: number | null }

export const scoreSet = (set: SetEntry, ex: SnapshotKind, bodyweight: number): SetScore | null => {
  if (!isSetComplete(set, ex)) return null;
  const load = setLoad(set.weight, ex.loadType, bodyweight)!;
  if (!isUnilateralSet(set)) return { score: estimateStrength(load, set.reps!, set.rir), left: null, right: null };
  const left = estimateStrength(load, set.left.reps!, set.left.rir);
  const right = estimateStrength(load, set.right.reps!, set.right.rir);
  return { score: (left + right) / 2, left, right };
};

const comparableReps = (s: SetEntry) => (isUnilateralSet(s) ? ((s.left.reps ?? 0) + (s.right.reps ?? 0)) / 2 : (s.reps ?? 0));

/** Heaviest completed set; more reps breaks ties. */
export const topSet = (sets: SetEntry[], ex: SnapshotKind): SetEntry | null =>
  sets.filter((s) => isSetComplete(s, ex)).reduce<SetEntry | null>((best, s) => {
    if (!best) return s;
    const d = (s.weight ?? 0) - (best.weight ?? 0);
    return d > 0 || (d === 0 && comparableReps(s) > comparableReps(best)) ? s : best;
  }, null);

export interface BestScore { score: number; set: SetEntry; rirMissing: boolean }

/** An exercise's session score: its single best set. */
export const bestScore = (sets: SetEntry[], ex: SnapshotKind, bodyweight: number): BestScore | null =>
  sets.reduce<BestScore | null>((best, set) => {
    const s = scoreSet(set, ex, bodyweight);
    return s && (!best || s.score > best.score) ? { score: s.score, set, rirMissing: isRirMissing(set) } : best;
  }, null);

/** Best estimate on one side, for the separate left and right lines. */
export const bestSideScore = (sets: SetEntry[], ex: SnapshotKind, bodyweight: number, side: 'left' | 'right'): { score: number; rirMissing: boolean } | null =>
  sets.reduce<{ score: number; rirMissing: boolean } | null>((best, set) => {
    const v = scoreSet(set, ex, bodyweight)?.[side] ?? null;
    return v !== null && isUnilateralSet(set) && (!best || v > best.score) ? { score: v, rirMissing: set[side].rir === null } : best;
  }, null);
