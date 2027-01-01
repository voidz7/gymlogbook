import { describe, expect, it } from 'vitest';
import { addDays, isValidDate, rangeStart, weekStart } from '../../src/calc/dates.ts';
import { countSets, muscleTimeline, performancesOf, previousPerformance, rankExercises, rankMuscles, trendOf, weeksInRange } from '../../src/calc/progress.ts';
import { nextSplitIndex, splitIndexFor } from '../../src/calc/split.ts';
import { bestScore, bestSideScore, estimateStrength, isSetComplete, scoreSet, topSet } from '../../src/calc/strength.ts';
import { calculateTrend, median, paceLabel } from '../../src/calc/trend.ts';
import { entry, exercise, session, set, uni } from './helpers.ts';

const ext = { loadType: 'external' as const };
const bw = { loadType: 'bodyweight' as const };

describe('estimated strength', () => {
  it('uses load × (1 + (reps + RIR) / 30)', () => expect(estimateStrength(100, 8, 2)).toBeCloseTo(133.333, 3));
  it('treats missing RIR as 0 and flags it', () => {
    expect(estimateStrength(100, 6, null)).toBe(estimateStrength(100, 6, 0));
    expect(bestScore([set(100, 6)], ext, 80)!.rirMissing).toBe(true);
    expect(bestScore([set(100, 6, 0)], ext, 80)!.rirMissing).toBe(false);
  });
  it('treats 4+ as 4', () => { expect(estimateStrength(60, 5, 4)).toBe(78); expect(estimateStrength(60, 5, 7)).toBe(78); });
  it('adds session bodyweight for bodyweight exercises', () => {
    expect(scoreSet(set(null, 6, 0), bw, 80)!.score).toBeCloseTo(96);
    expect(scoreSet(set(10, 6, 0), bw, 80)!.score).toBeCloseTo(108);
  });
  it('averages left and right', () => {
    const s = scoreSet(uni(30, [10, 0], [5, 2]), ext, 80)!;
    expect(s).toMatchObject({ left: 40, right: 37 });
    expect(s.score).toBe(38.5);
  });
  it('flags a unilateral set when either side has no RIR', () => expect(bestScore([uni(30, [10, 1], [10, null])], ext, 80)!.rirMissing).toBe(true));
  it('uses the best set of the session, not the heaviest', () => expect(bestScore([set(100, 1, 0), set(90, 10, 0)], ext, 80)!.score).toBe(120));
  it('finds each side’s own best', () => {
    const sets = [uni(10, [10, 0], [5, 0]), uni(10, [6, 0], [9, 0])];
    expect(bestSideScore(sets, ext, 80, 'left')!.score).toBeCloseTo(13.333, 3);
    expect(bestSideScore(sets, ext, 80, 'right')!.score).toBe(13);
  });
  it('ignores incomplete sets', () => {
    expect(isSetComplete(set(null, 5), ext)).toBe(false);
    expect(isSetComplete(set(0, 5), ext)).toBe(true);
    expect(isSetComplete(set(null, 5), bw)).toBe(true);
    expect(isSetComplete(set(20, null, 2), ext)).toBe(false);
    expect(isSetComplete(set(20, 0), ext)).toBe(false);
    expect(isSetComplete(uni(20, [5, null], [null, null]), ext)).toBe(false);
    expect(bestScore([set(50, null)], ext, 80)).toBeNull();
  });
  it('top set: heaviest, then most reps', () => {
    const a = set(50, 5), b = set(50, 7), c = set(40, 12), d = set(60, null);
    expect(topSet([a, b, c, d], ext)).toBe(b);
  });
});

describe('trend', () => {
  const pts = (days: number[], f: (d: number) => number) => days.map((d) => ({ date: addDays('2026-01-05', d), score: f(d) }));
  it('gives % change per 4 weeks relative to the average', () => {
    const t = calculateTrend(pts([0, 14, 28, 42, 56], (d) => 100 + d / 2.8));
    expect(t.ok && t.rate).toBeCloseTo((10 / 110) * 100, 6);
  });
  it('is 0 for flat scores and negative for falling ones', () => {
    const flat = calculateTrend(pts([0, 7, 14, 21], () => 50)), fall = calculateTrend(pts([0, 7, 14, 21], (d) => 50 - d / 10));
    expect(flat.ok && flat.rate).toBe(0); expect(fall.ok && fall.rate).toBeLessThan(0);
  });
  it('needs 4 sessions', () => expect(calculateTrend(pts([0, 30, 60], () => 1))).toMatchObject({ ok: false, sessionsNeeded: 1, daysNeeded: 0 }));
  it('needs 3 weeks', () => {
    expect(calculateTrend(pts([0, 5, 10, 20], () => 1))).toMatchObject({ ok: false, sessionsNeeded: 1, daysNeeded: 1 });
    expect(calculateTrend(pts([0, 5, 10, 21], () => 1)).ok).toBe(true);
  });
  it('handles no data and same-day sessions', () => {
    expect(calculateTrend([])).toMatchObject({ ok: false, sessionsNeeded: 4, daysNeeded: 21 });
    expect(calculateTrend(pts([0, 0, 0, 0, 0], () => 1)).ok).toBe(false);
  });
  it('labels relative to my own median', () => {
    expect(median([3, 1, 2])).toBe(2); expect(median([1, 2, 3, 4])).toBe(2.5);
    expect([6, 2.3, 1].map((r) => paceLabel(r, [6, 2.3, 1]))).toEqual(['faster', 'typical', 'slower']);
    expect(paceLabel(-3, [-3, -1, 2])).toBe('slower');
    expect(paceLabel(5, [5, 1])).toBeNull();
  });
});

describe('sets and muscles', () => {
  const press = exercise('press', { secondary: ['triceps', 'front-delts'] }), ext1 = exercise('pushdown', { primary: 'triceps', unilateral: true });
  const map = new Map([press, ext1].map((e) => [e.id, e]));
  it('counts 1 direct and 0.5 per secondary; a unilateral set is one set', () => {
    const c = countSets([session('2026-01-05', [entry(press, [set(50, 5), set(50, 5), set(50, null)]), entry(ext1, [uni(10, [8, 0], [8, 0])])])], map);
    expect(c.get('chest')).toEqual({ direct: 2, weighted: 2 });
    expect(c.get('triceps')).toEqual({ direct: 1, weighted: 2 });
    expect(c.get('front-delts')).toEqual({ direct: 0, weighted: 1 });
  });
  it('uses current muscle tags for past sessions', () => {
    const s = session('2026-01-05', [entry(press, [set(50, 5)])]);
    expect(countSets([s], new Map([['press', { ...press, primary: 'triceps' as const, secondary: [] }]])).has('chest')).toBe(false);
    expect(s.exercises[0]!.primary).toBe('chest');
  });
  it('averages weeks from the first session, never less than one', () => {
    const s = [session('2026-01-05', [])];
    expect(weeksInRange(s, null, '2026-01-07')).toBe(1);
    expect(weeksInRange(s, '2025-12-01', '2026-01-18')).toBe(2);
  });
  const grow = (ex: typeof press, pct: number) => [0, 7, 14, 21, 28].map((d) => session(addDays('2026-01-05', d), [entry(ex, [set(100 * (1 + (pct * d) / 2800), 10, 0)])]));
  it('muscle rate is the average of its primary exercises with a rate', () => {
    const fly = exercise('fly'), dips = exercise('dips');
    const all = [...grow(press, 10), ...grow(fly, 2), session('2026-01-05', [entry(dips, [set(1, 1)])])];
    const list = [press, fly, dips], r = rankExercises(list, all, null, '2026-02-02');
    const rate = (id: string) => { const t = r.find((x) => x.id === id)!.trend; return t.ok ? t.rate : NaN; };
    const chest = rankMuscles(list, all, null, '2026-02-02').find((m) => m.id === 'chest')!;
    expect(chest.trend.ok && chest.trend.rate).toBeCloseTo((rate('press') + rate('fly')) / 2);
    expect(chest).toMatchObject({ rated: 2, exerciseCount: 3 });
    expect(r.map((x) => x.id)).toEqual(['press', 'fly', 'dips']);
  });
  it('a new exercise does not make the muscle index jump', () => {
    const fly = exercise('fly');
    const t = muscleTimeline('chest', [press, fly], [
      session('2026-01-05', [entry(press, [set(100, 10)])]), session('2026-01-12', [entry(press, [set(110, 10)])]),
      session('2026-01-19', [entry(press, [set(110, 10)]), entry(fly, [set(5, 10)])]), session('2026-02-02', [entry(press, [set(110, 10)])]),
    ], null, '2026-02-02');
    expect(t.map((w) => w.index && Math.round(w.index))).toEqual([100, 110, 110, null, 110]);
    expect(t.map((w) => w.direct)).toEqual([1, 1, 2, 0, 1]);
  });
  it('reads old sets by their own snapshot after an exercise changes type', () => {
    const s = session('2026-01-05', [entry(ext1, [uni(10, [6, 0], [6, 0])])]);
    expect(performancesOf('pushdown', [s])[0]!.best.score).toBe(12);
    expect(trendOf(performancesOf('pushdown', [s])).ok).toBe(false);
  });
  it('previous performance comes from any routine, before the given session', () => {
    const a = session('2026-01-01', [entry(press, [set(1, 1)])]), b = session('2026-01-05', [entry(press, [set(2, 1)])], { routineId: 'F' }), c = session('2026-01-09', [entry(press, [set(3, 1)])]);
    expect(previousPerformance('press', [a, b, c], c)!.sessionId).toBe(b.id);
    expect(previousPerformance('press', [a, b, c])!.sessionId).toBe(c.id);
    expect(previousPerformance('press', [a, b, c], a)).toBeNull();
  });
});

describe('split and dates', () => {
  const s = (date: string, routineId: string, splitIndex: number | null = null) => session(date, [], { routineId, splitIndex });
  it('follows the last completed session', () => {
    expect(nextSplitIndex(['U', 'L'], [])).toBe(0);
    expect(nextSplitIndex(['U', 'L'], [s('2026-01-01', 'U')])).toBe(1);
    expect(nextSplitIndex(['U', 'L'], [s('2026-01-03', 'L'), s('2026-01-01', 'U')])).toBe(0);
    expect(nextSplitIndex(['U', 'L'], [s('2026-01-01', 'U'), { ...s('2026-01-02', 'L'), status: 'active' }])).toBe(1);
    expect(nextSplitIndex([], [])).toBeNull();
  });
  it('handles repeats, edits and routines outside the split', () => {
    expect(nextSplitIndex(['U', 'L', 'U', 'F'], [s('2026-01-01', 'U', 2)])).toBe(3);
    expect(nextSplitIndex(['L', 'U', 'F'], [s('2026-01-01', 'U', 0)])).toBe(2);
    expect(nextSplitIndex(['U', 'L'], [s('2026-01-01', 'U'), s('2026-01-02', 'X')])).toBe(1);
    expect(splitIndexFor(['U', 'L', 'U', 'F'], 'U', 1)).toBe(2);
    expect(splitIndexFor(['U', 'L'], 'X', 1)).toBeNull();
  });
  it('weeks start on Monday', () => { expect(weekStart('2026-01-04')).toBe('2025-12-29'); expect(weekStart('2026-01-05')).toBe('2026-01-05'); });
  it('ranges and validation', () => {
    expect(rangeStart('4w', '2026-01-28')).toBe('2026-01-01'); expect(rangeStart('year', '2026-05-05')).toBe('2026-01-01'); expect(rangeStart('all', '2026-05-05')).toBeNull();
    expect(isValidDate('2026-02-30')).toBe(false); expect(isValidDate('2028-02-29')).toBe(true);
  });
});
