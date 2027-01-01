import { useMemo, useState, type ReactNode } from 'react';
import { RANGES, rangeStart, today } from '../calc/dates.ts';
import { muscleTimeline, performancesOf, rankExercises, rankMuscles, trendOf, type Ranked } from '../calc/progress.ts';
import { dayNumber } from '../calc/dates.ts';
import { setLoad } from '../calc/strength.ts';
import type { Pace, Trend } from '../calc/trend.ts';
import { isUnilateralSet, muscleName, type Exercise, type MuscleId, type Session } from '../types.ts';
import { ACCENT, BLUE, Chart, GUIDE, Legend } from '../ui/Chart.tsx';
import { Screen, Segmented } from '../ui/components.tsx';
import { chartTime, formatDate, formatSet, formatSetRir, needsText, num, pct } from '../ui/format.ts';
import { progressTab, rangeStore, useExercises, useSessions } from '../ui/hooks.ts';
import { SetList } from './SessionDetail.tsx';

const RangeControl = () => <Segmented label="Date range" options={RANGES} value={rangeStore.use()} onChange={rangeStore.set} />;
const PACE: Record<Pace, string> = { faster: 'Faster', typical: 'Typical', slower: 'Slower' };

export const HowCalculated = () => (
  <details className="how"><summary>How is this calculated?</summary><div className="stack">
    <p><strong>Estimated strength</strong> is an estimate, not a tested max. For each set: load × (1 + (reps + RIR) ÷ 30). If RIR wasn’t logged it counts as 0, which can make that set look weaker than it was. 4+ counts as 4.</p>
    <p><strong>Load</strong> is the weight, or your bodyweight that day plus any added weight for bodyweight exercises. Left and right are averaged for the overall score.</p>
    <p><strong>Session score</strong> is your best set by estimated strength. <strong>Top set</strong> is the heaviest weight, with more reps breaking ties.</p>
    <p><strong>Rate</strong> is a straight line fitted through the session scores in the chosen range, shown as % change per 4 weeks, relative to the average score. It needs at least 4 sessions covering at least 3 weeks.</p>
    <p><strong>A muscle’s rate</strong> is the average rate of the exercises that have it as primary muscle.</p>
    <p><strong>Faster, typical, slower</strong> compare with your own median. Typical means within 0.5 points of it, or within a quarter of it if that is wider. Labels need at least 3 rates.</p>
    <p><strong>Strength index</strong> starts at 100. Each week it moves by the average change across the muscle’s exercises, each compared only with itself.</p>
    <p><strong>Weekly sets</strong>: a set counts 1 for the primary muscle and 0.5 for each secondary muscle. “Direct” is primary sets only; “weighted” includes the halves. Weeks start on Monday.</p>
    <p>These numbers show what happened, not why.</p>
  </div></details>
);

const weekly = (r: Ranked, muscle: boolean) => muscle
  ? `${num(r.weeklySets.direct, 1)} direct, ${num(r.weeklySets.weighted, 1)} weighted sets a week`
  : `${num(r.weeklySets.direct, 1)} ${num(r.weeklySets.direct, 1) === '1' ? 'set' : 'sets'} a week`;

const Ranking = ({ list, muscle }: { list: Ranked[]; muscle: boolean }) => {
  const rated = list.filter((r) => r.trend.ok), waiting = list.filter((r) => !r.trend.ok);
  const max = Math.max(...rated.map((r) => Math.abs(r.trend.ok ? r.trend.rate : 0)), 0.1);
  const hasNegative = rated.some((r) => r.trend.ok && r.trend.rate < 0);
  const href = (r: Ranked) => `#/progress/${muscle ? 'muscle' : 'exercise'}/${r.id}`;
  return <>
    {rated.length > 0 && <p className="muted">Change in estimated strength per 4 weeks, fastest first.</p>}
    {rated.map((r) => {
      const rate = r.trend.ok ? r.trend.rate : 0, width = (Math.abs(rate) / max) * (hasNegative ? 50 : 100);
      return (
        <a key={r.id} className="rank" href={href(r)}>
          <span className="rank-name">{r.name}</span><strong className="rank-rate">{pct(rate)}</strong>
          <span className="bar" aria-hidden="true"><i className={rate < 0 ? 'neg' : ''} style={{ width: `${width}%`, left: hasNegative ? `${rate < 0 ? 50 - width : 50}%` : 0 }} /></span>
          <small>{r.pace && <b>{PACE[r.pace]}</b>}{rate < 0 && <b className="flag">▼ Negative trend</b>}{weekly(r, muscle)}</small>
        </a>);
    })}
    {waiting.length > 0 && <section className="waiting"><h3>Not enough data yet</h3>
      {waiting.map((r) => <a key={r.id} className="row" href={href(r)}><span className="grow">{r.name}<small>{r.trend.ok ? '' : muscle && r.trend.sessions === 0 ? 'No exercise has this as its primary muscle' : needsText(r.trend)}</small><small>{weekly(r, muscle)}</small></span></a>)}</section>}
  </>;
};

export const Progress = () => {
  const sessions = useSessions(), exercises = useExercises();
  const tab = progressTab.use(), from = rangeStart(rangeStore.use(), today());
  const list = useMemo((): Ranked[] | null => sessions && exercises ? (tab === 'muscles' ? rankMuscles : rankExercises)(exercises, sessions, from, today()) : null, [sessions, exercises, tab, from]);
  if (!list) return null;
  return (
    <Screen title="Progress">
      <RangeControl />
      <Segmented label="Group by" value={tab} onChange={progressTab.set} options={[['muscles', 'Muscle groups'], ['exercises', 'Exercises']]} />
      {list.length ? <Ranking list={list} muscle={tab === 'muscles'} /> : <p className="empty">{sessions!.some((s) => s.status === 'completed') ? 'No sessions in this range. Try a longer one.' : 'Progress appears after you log workouts. Each exercise needs 4 sessions covering at least 3 weeks for a rate.'}</p>}
      <HowCalculated />
    </Screen>
  );
};

const paceText = (p: Pace) => (p === 'faster' ? 'Faster than your median' : p === 'slower' ? 'Slower than your median' : 'Typical for you');

const RateBlock = ({ trend, pace }: { trend: Trend; pace: Pace | null }) => trend.ok ? (
  <div className="rate"><strong>{pct(trend.rate)}</strong><span>estimated strength per 4 weeks<small>{pace && <b>{paceText(pace)}</b>}{trend.rate < 0 && <b className="flag">▼ Negative trend</b>}</small></span></div>
) : <p className="notice"><strong>Not enough data yet.</strong> {needsText(trend)}.</p>;

const Readout = ({ children }: { children: ReactNode }) => <p className="readout" aria-live="polite">{children}</p>;

const ExerciseCharts = ({ ex, exercises, sessions }: { ex: Exercise; exercises: Exercise[]; sessions: Session[] }) => {
  const from = rangeStart(rangeStore.use(), today());
  const perf = useMemo(() => performancesOf(ex.id, sessions, from), [ex.id, sessions, from]);
  const pace = useMemo(() => rankExercises(exercises, sessions, from, today()).find((r) => r.id === ex.id)?.pace ?? null, [ex.id, exercises, sessions, from]);
  const [picked, setPicked] = useState<number | null>(null);
  if (!perf.length) return <p className="empty">No sessions in this range.</p>;
  const at = picked !== null && picked < perf.length ? picked : perf.length - 1, p = perf[at]!;
  const x = perf.map((q) => chartTime(q.date));
  const trend = trendOf(perf);
  const sided = perf.some((q) => isUnilateralSet(q.top)), bw = perf.some((q) => q.snapshot.loadType === 'bodyweight');
  const reps = (side: 'left' | 'right') => perf.map((q) => (isUnilateralSet(q.top) ? q.top[side].reps : null));
  const sel = { x, selected: at, onSelect: setPicked };
  const missing = perf.some((q) => q.best.rirMissing);
  const score = sided
    ? [{ label: 'Left', color: ACCENT, values: perf.map((q) => q.left?.score ?? null), hollow: perf.map((q) => q.left?.rirMissing ?? false) },
      { label: 'Right', color: BLUE, dash: [6, 4], values: perf.map((q) => q.right?.score ?? null), hollow: perf.map((q) => q.right?.rirMissing ?? false) },
      ...(perf.some((q) => !q.left) ? [{ label: 'Both', color: '#f5f6f0', values: perf.map((q) => (q.left ? null : q.best.score)), hollow: perf.map((q) => q.best.rirMissing) }] : [])]
    : [{ label: 'Estimated strength', color: ACCENT, values: perf.map((q) => q.best.score), hollow: perf.map((q) => q.best.rirMissing) }];
  const line = trend.ok ? [{ label: 'Trend', color: GUIDE, dash: [3, 4], guide: true, values: perf.map((q) => trend.intercept + trend.slope * dayNumber(q.date)) }] : [];
  return <>
    <RateBlock trend={trend} pace={pace} />
    <section className="rule"><h3>Top set</h3>
      <Readout>{formatDate(p.date)}: <strong>{formatSet(p.top, p.snapshot.loadType)}</strong>, {formatSetRir(p.top)}</Readout>
      <h4>{bw ? 'Load, kg (bodyweight + added)' : 'Weight, kg'}</h4>
      <Chart label="Top set weight over time" height={140} hideDates {...sel} series={[{ label: 'Weight', color: ACCENT, values: perf.map((q) => setLoad(q.top.weight, q.snapshot.loadType, q.bodyweight)) }]} />
      <h4>Reps</h4>
      <Chart label="Top set reps over time" height={140} {...sel} series={sided
        ? [{ label: 'Left', color: ACCENT, values: reps('left') }, { label: 'Right', color: BLUE, dash: [6, 4], values: reps('right') }, ...(perf.some((q) => !isUnilateralSet(q.top)) ? [{ label: 'Both', color: '#f5f6f0', values: perf.map((q) => (isUnilateralSet(q.top) ? null : q.top.reps)) }] : [])]
        : [{ label: 'Reps', color: ACCENT, values: perf.map((q) => (isUnilateralSet(q.top) ? null : q.top.reps)) }]} />
      {sided && <Legend items={[{ label: 'Left', color: ACCENT }, { label: 'Right', color: BLUE, dash: true }]} />}
    </section>
    <section className="rule"><h3>Estimated strength, kg</h3>
      <Readout>{formatDate(p.date)}: <strong>{p.left && p.right ? `L ${num(p.left.score, 1)} / R ${num(p.right.score, 1)}` : num(p.best.score, 1)}</strong>, {formatSet(p.best.set, p.snapshot.loadType)}, {formatSetRir(p.best.set)}</Readout>
      <Chart label="Estimated strength over time" {...sel} series={[...line, ...score]} />
      <Legend items={[...(sided ? [{ label: 'Left', color: ACCENT }, { label: 'Right', color: BLUE, dash: true }] : []), ...(trend.ok ? [{ label: sided ? 'Trend (average of both)' : 'Trend', color: GUIDE, dash: true }] : []), ...(missing ? [{ label: 'RIR not logged', color: ACCENT, hollow: true }] : [])]} />
    </section>
  </>;
};

export const ExerciseProgress = ({ id }: { id: string }) => {
  const sessions = useSessions(), exercises = useExercises();
  if (!sessions || !exercises) return null;
  const ex = exercises.find((e) => e.id === id);
  if (!ex) return <Screen title="Exercise" back="/progress"><p className="empty">This exercise no longer exists.</p></Screen>;
  const all = performancesOf(id, sessions).reverse();
  return (
    <Screen title={ex.name} back="/progress">
      <p className="muted">{muscleName(ex.primary)}{ex.secondary.length ? `, with ${ex.secondary.map(muscleName).join(', ').toLowerCase()}` : ''}{ex.archived ? '. Archived' : ''}</p>
      {all.length ? <>
        <RangeControl />
        <ExerciseCharts ex={ex} exercises={exercises} sessions={sessions} />
        <section className="rule"><h3>Every session ({all.length})</h3>
          {all.map((p) => <a key={p.sessionId} className="hist" href={`#/history/${p.sessionId}`}><span>{formatDate(p.date)}<small>{p.routineName}{p.source === 'baseline' ? ', baseline' : ''}{p.snapshot.name !== ex.name ? `, as “${p.snapshot.name}”` : ''}</small></span><SetList sets={p.sets} loadType={p.snapshot.loadType} /></a>)}</section>
      </> : <p className="empty">You haven’t logged this exercise yet.</p>}
      <HowCalculated />
    </Screen>
  );
};

export const MuscleProgress = ({ id }: { id: string }) => {
  const sessions = useSessions(), exercises = useExercises();
  const from = rangeStart(rangeStore.use(), today());
  const [picked, setPicked] = useState<number | null>(null);
  const data = useMemo(() => sessions && exercises && {
    weeks: muscleTimeline(id as MuscleId, exercises, sessions, from, today()),
    muscle: rankMuscles(exercises, sessions, from, today()).find((m) => m.id === id),
    ranked: rankExercises(exercises, sessions, from, today()),
  }, [sessions, exercises, from, id]);
  if (!data || !exercises) return null;
  const { weeks, muscle, ranked } = data;
  const tags = new Map(exercises.map((e) => [e.id, e]));
  const primary = ranked.filter((r) => tags.get(r.id)!.primary === id), secondary = ranked.filter((r) => tags.get(r.id)!.primary !== id && tags.get(r.id)!.secondary.includes(id as MuscleId));
  const at = picked !== null && picked < weeks.length ? picked : weeks.length - 1, w = weeks[at];
  const x = weeks.map((q) => chartTime(q.week));
  const shared = { x, selected: at, onSelect: setPicked, range: [x[0]!, x.at(-1)!] as [number, number] };
  const hasIndex = weeks.some((q) => q.index !== null);
  return (
    <Screen title={muscleName(id)} back="/progress">
      <RangeControl />
      {!muscle || !w ? <p className="empty">No sets for this muscle in this range.</p> : <>
        {primary.length ? <RateBlock trend={muscle.trend} pace={muscle.pace} /> : <p className="notice">No exercise has this as its primary muscle, so there is no strength rate. Set counts are below.</p>}
        <p>{weekly(muscle, true)} on average</p>
        <section className="rule">
          <Readout>Week of {formatDate(w.week, false)}: <strong>{num(w.direct)} direct, {num(w.weighted)} weighted sets</strong>{w.index !== null ? `, index ${num(w.index, 1)}` : ''}</Readout>
          {hasIndex && <><h4>Strength index (100 = start of range)</h4>
            <Chart label={`${muscleName(id)} strength index by week`} height={170} hideDates {...shared} series={[{ label: 'Index', color: ACCENT, values: weeks.map((q) => q.index) }]} /></>}
          <h4>Weekly sets</h4>
          <Chart label={`${muscleName(id)} sets by week`} height={150} zero {...shared} series={[{ label: 'Weighted', color: '#4b5040', bars: true, values: weeks.map((q) => q.weighted) }, { label: 'Direct', color: ACCENT, bars: true, values: weeks.map((q) => q.direct) }]} />
          <div className="legend"><span><i className="swatch" style={{ background: ACCENT }} />Direct</span><span><i className="swatch" style={{ background: '#4b5040' }} />Weighted total</span></div>
          <p className="muted">The current week may be incomplete.</p>
          <details className="how"><summary>Show as a table</summary><table><thead><tr><th>Week of</th><th>Direct</th><th>Weighted</th><th>Index</th></tr></thead><tbody>{[...weeks].reverse().map((q) => <tr key={q.week}><td>{formatDate(q.week, false)}</td><td>{num(q.direct)}</td><td>{num(q.weighted)}</td><td>{q.index === null ? '–' : num(q.index, 1)}</td></tr>)}</tbody></table></details>
        </section>
        {([['Primary exercises', primary], ['Secondary exercises (half a set each)', secondary]] as const).map(([title, list]) => list.length > 0 && (
          <section key={title} className="rule"><h3>{title}</h3>{list.map((r) => <a key={r.id} className="row" href={`#/progress/exercise/${r.id}`}><span className="grow">{r.name}<small>{weekly(r, false)}{r.trend.ok ? '' : `. Not enough data yet: ${needsText(r.trend)}`}</small></span>{r.trend.ok && <span className="delta">{pct(r.trend.rate)}</span>}</a>)}</section>))}
      </>}
      <HowCalculated />
    </Screen>
  );
};
