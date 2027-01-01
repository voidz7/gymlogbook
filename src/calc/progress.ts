import { muscleName, type Exercise, type MuscleId, type Session, type SessionExercise, type SetEntry } from '../types.ts';
import { addDays, dayNumber, weekStart } from './dates.ts';
import { compareSessions } from './split.ts';
import { bestScore, bestSideScore, isSetComplete, topSet, type BestScore } from './strength.ts';
import { calculateTrend, paceLabel, type Pace, type Trend } from './trend.ts';

export interface Performance {
  sessionId: string;
  date: string;
  routineName: string;
  source: Session['source'];
  bodyweight: number;
  /** Snapshot as performed: how the numbers must be read, even if the exercise changed since. */
  snapshot: SessionExercise;
  sets: SetEntry[];
  best: BestScore;
  top: SetEntry;
  left: { score: number; rirMissing: boolean } | null;
  right: { score: number; rirMissing: boolean } | null;
}

export const completedSessions = (sessions: Session[], from: string | null = null): Session[] =>
  sessions.filter((s) => s.status === 'completed' && (!from || s.date >= from)).sort(compareSessions);

/** Every session with at least one completed set of the exercise, oldest first. */
export const performancesOf = (exerciseId: string, sessions: Session[], from: string | null = null): Performance[] =>
  completedSessions(sessions, from).flatMap((s) => {
    const entries = s.exercises.filter((e) => e.exerciseId === exerciseId);
    const snapshot = entries[0];
    if (!snapshot) return [];
    const sets = entries.flatMap((e) => e.sets).filter((set) => isSetComplete(set, snapshot));
    const best = bestScore(sets, snapshot, s.bodyweight);
    const top = topSet(sets, snapshot);
    if (!best || !top) return [];
    return [{
      sessionId: s.id, date: s.date, routineName: s.routineName, source: s.source, bodyweight: s.bodyweight, snapshot, sets, best, top,
      left: bestSideScore(sets, snapshot, s.bodyweight, 'left'),
      right: bestSideScore(sets, snapshot, s.bodyweight, 'right'),
    }];
  });

/** Most recent performance strictly before the given session (or the latest of all when there is none). */
export const previousPerformance = (exerciseId: string, sessions: Session[], before?: Session): Performance | null =>
  performancesOf(exerciseId, sessions.filter((s) => s.id !== before?.id && (!before || compareSessions(s, before) < 0))).at(-1) ?? null;

export const trendOf = (performances: Performance[]): Trend =>
  calculateTrend(performances.map((p) => ({ date: p.date, score: p.best.score })));

export interface SetCount { direct: number; weighted: number }
/** 1 per set for the primary muscle, 0.5 for each secondary. Uses today's muscle tags for all dates. */
export const countSets = (sessions: Session[], exercises: Map<string, Exercise>): Map<MuscleId, SetCount> => {
  const out = new Map<MuscleId, SetCount>();
  const add = (m: MuscleId, direct: number, weighted: number) => {
    const c = out.get(m) ?? { direct: 0, weighted: 0 };
    out.set(m, { direct: c.direct + direct, weighted: c.weighted + weighted });
  };
  for (const s of sessions) for (const e of s.exercises) {
    const n = e.sets.filter((set) => isSetComplete(set, e)).length;
    if (!n) continue;
    const tags = exercises.get(e.exerciseId) ?? e;
    add(tags.primary, n, n);
    for (const m of new Set(tags.secondary)) if (m !== tags.primary) add(m, 0, n * 0.5);
  }
  return out;
};

/** Weeks covered: from the range start or first session, whichever is later, up to today. At least one. */
export const weeksInRange = (sessions: Session[], from: string | null, now: string): number => {
  const first = completedSessions(sessions)[0]?.date;
  if (!first) return 1;
  const start = from && from > first ? from : first;
  return Math.max((dayNumber(now) - dayNumber(start) + 1) / 7, 1);
};

export interface Ranked { id: string; name: string; trend: Trend; pace: Pace | null; weeklySets: SetCount }
export interface RankedMuscle extends Ranked { id: MuscleId; rated: number; exerciseCount: number }

const byRate = (a: Ranked, b: Ranked) =>
  a.trend.ok && b.trend.ok ? b.trend.rate - a.trend.rate
    : a.trend.ok !== b.trend.ok ? (a.trend.ok ? -1 : 1)
      : b.trend.sessions - a.trend.sessions || a.name.localeCompare(b.name);

const rates = (list: Ranked[]) => list.flatMap((r) => (r.trend.ok ? [r.trend.rate] : []));
const withPace = <T extends Ranked>(list: T[]): T[] => {
  const all = rates(list);
  return list.map((r) => ({ ...r, pace: r.trend.ok ? paceLabel(r.trend.rate, all) : null })).sort(byRate);
};

export const rankExercises = (exercises: Exercise[], sessions: Session[], from: string | null, now: string): Ranked[] => {
  const weeks = weeksInRange(sessions, from, now);
  return withPace(exercises.flatMap((ex): Ranked[] => {
    const p = performancesOf(ex.id, sessions, from);
    if (!p.length) return [];
    const n = p.reduce((a, x) => a + x.sets.length, 0) / weeks;
    return [{ id: ex.id, name: ex.name, trend: trendOf(p), pace: null, weeklySets: { direct: n, weighted: n } }];
  }));
};

/** A muscle's rate is the plain average of the rates of exercises where it is the primary muscle. */
export const rankMuscles = (exercises: Exercise[], sessions: Session[], from: string | null, now: string): RankedMuscle[] => {
  const weeks = weeksInRange(sessions, from, now);
  const counts = countSets(completedSessions(sessions, from), new Map(exercises.map((e) => [e.id, e])));
  const ranked = rankExercises(exercises, sessions, from, now);
  const primaryOf = new Map(exercises.map((e) => [e.id, e.primary]));
  return withPace([...counts].map(([id, c]): RankedMuscle => {
    const mine = ranked.filter((r) => primaryOf.get(r.id) === id);
    const ok = rates(mine);
    // With no rate yet, report the exercise that is closest to having one.
    const closest = mine.map((r) => r.trend).filter((t) => !t.ok)
      .sort((a, b) => a.sessionsNeeded - b.sessionsNeeded || a.daysNeeded - b.daysNeeded)[0];
    const trend: Trend = ok.length
      ? { ok: true, rate: ok.reduce((a, b) => a + b, 0) / ok.length, slope: 0, intercept: 0, sessions: ok.length }
      : closest ?? { ok: false, sessions: 0, sessionsNeeded: 4, daysNeeded: 21 };
    return { id, name: muscleName(id), trend, pace: null, rated: ok.length, exerciseCount: mine.length, weeklySets: { direct: c.direct / weeks, weighted: c.weighted / weeks } };
  }));
};

export interface MuscleWeek { week: string; index: number | null; direct: number; weighted: number }
const CARRY_WEEKS = 4;

/**
 * One row per calendar week: set counts plus a strength index (100 = first week of the range).
 * Each week the index moves by the average change across the muscle's exercises, comparing every exercise
 * only with itself. So adding or dropping an exercise can't cause a jump. An exercise not trained that week
 * counts as unchanged, until it has been absent for more than 4 weeks.
 */
export const muscleTimeline = (muscle: MuscleId, exercises: Exercise[], sessions: Session[], from: string | null, now: string): MuscleWeek[] => {
  const inRange = completedSessions(sessions, from);
  if (!inRange.length) return [];
  const map = new Map(exercises.map((e) => [e.id, e]));
  const byWeek = new Map<string, Session[]>();
  for (const s of inRange) { const w = weekStart(s.date); byWeek.set(w, [...(byWeek.get(w) ?? []), s]); }
  const mine = exercises.filter((e) => e.primary === muscle);
  const last = new Map<string, { score: number; week: number }>();
  let index: number | null = null;
  const out: MuscleWeek[] = [];
  const end = weekStart(now);
  for (let week = weekStart(inRange[0]!.date), i = 0; week <= end; week = addDays(week, 7), i++) {
    const ss = byWeek.get(week) ?? [];
    const ratios: number[] = [];
    let trained = false;
    for (const ex of mine) {
      const scores = performancesOf(ex.id, ss).map((p) => p.best.score);
      const prev = last.get(ex.id);
      if (scores.length) {
        trained = true;
        const score = Math.max(...scores);
        if (prev && prev.score > 0) ratios.push(score / prev.score);
        last.set(ex.id, { score, week: i });
      } else if (prev && i - prev.week <= CARRY_WEEKS) ratios.push(1);
    }
    if (trained) index = index === null ? 100 : index * (ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : 1);
    const c = countSets(ss, map).get(muscle) ?? { direct: 0, weighted: 0 };
    out.push({ week, index: trained ? index : null, ...c });
  }
  return out;
};

export const sessionsPerWeek = (sessions: Session[], from: string | null, now: string): { week: string; count: number }[] => {
  const done = completedSessions(sessions, from);
  if (!done.length) return [];
  const counts = new Map<string, number>();
  for (const s of done) counts.set(weekStart(s.date), (counts.get(weekStart(s.date)) ?? 0) + 1);
  const out = [];
  for (let w = weekStart(done[0]!.date); w <= weekStart(now); w = addDays(w, 7)) out.push({ week: w, count: counts.get(w) ?? 0 });
  return out;
};
