import { useState } from 'react';
import { addDays, dayNumber, isValidDate, today, weekStart } from '../calc/dates.ts';
import { completedSessions, sessionsPerWeek } from '../calc/progress.ts';
import { startWorkout } from '../db/actions.ts';
import type { Session } from '../types.ts';
import { ACCENT, Chart } from '../ui/Chart.tsx';
import { IconButton, MarkerIcon, NumberInput, Screen, Sheet } from '../ui/components.tsx';
import { chartTime, formatDate, formatDuration, formatMonth, plural } from '../ui/format.ts';
import { go, useActive, useRoutines, useSessions, useSettings } from '../ui/hooks.ts';

const SessionRow = ({ s }: { s: Session }) => (
  <a className="row" href={`#/history/${s.id}`}><MarkerIcon marker={s.marker} size={36} />
    <span className="grow">{s.routineName}<small>{formatDate(s.date)}{s.source === 'baseline' ? ', baseline' : s.startedAt && s.endedAt ? `, ${formatDuration(s.endedAt - s.startedAt)}` : ''}</small></span>
    <span className="side-note">{plural(s.exercises.reduce((a, e) => a + e.sets.length, 0), 'set')}</span></a>
);

const Calendar = ({ sessions }: { sessions: Session[] }) => {
  const [month, setMonth] = useState(`${today().slice(0, 7)}-01`);
  const [day, setDay] = useState<Session[] | null>(null);
  const move = (n: number) => { const [y, m] = month.split('-').map(Number); const d = new Date(y!, m! - 1 + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`); };
  const first = weekStart(month);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i)).filter((_, i, all) => all[i - (i % 7)]!.slice(0, 7) <= month.slice(0, 7));
  const byDate = new Map<string, Session[]>();
  for (const s of sessions) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);
  const legend = new Map(sessions.filter((s) => s.date.startsWith(month.slice(0, 7))).map((s) => [`${s.routineName}|${s.marker.letter}|${s.marker.shape}`, s]));
  return (
    <section aria-label="Calendar">
      <div className="row-between"><IconButton icon="back" label="Previous month" onClick={() => move(-1)} /><h2 className="month">{formatMonth(month)}</h2><IconButton icon="next" label="Next month" disabled={month.slice(0, 7) >= today().slice(0, 7)} onClick={() => move(1)} /></div>
      <div className="cal">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="dow" aria-hidden="true">{d}</span>)}
        {cells.map((d) => {
          if (d.slice(0, 7) !== month.slice(0, 7)) return <span key={d} />;
          const ss = byDate.get(d), n = Number(d.slice(8));
          return ss ? (
            <button key={d} className={d === today() ? 'day now' : 'day'} aria-label={`${formatDate(d)}: ${ss.map((s) => s.routineName).join(', ')}`} onClick={() => (ss.length === 1 ? go(`/history/${ss[0]!.id}`) : setDay(ss))}>
              <small>{n}</small><MarkerIcon marker={ss.at(-1)!.marker} size={30} />{ss.length > 1 && <em>+{ss.length - 1}</em>}</button>
          ) : <span key={d} className={d === today() ? 'day now' : 'day'}><small>{n}</small></span>;
        })}
      </div>
      <div className="legend">{[...legend].map(([k, s]) => <span key={k}><MarkerIcon marker={s.marker} size={22} />{s.routineName}</span>)}{!legend.size && <span>No sessions this month</span>}</div>
      {day && <Sheet title={formatDate(day[0]!.date)} onClose={() => setDay(null)}>{day.map((s) => <SessionRow key={s.id} s={s} />)}</Sheet>}
    </section>
  );
};

export const History = () => {
  const all = useSessions();
  const [limit, setLimit] = useState(30);
  const [picked, setPicked] = useState<number | null>(null);
  if (!all) return null;
  const sessions = completedSessions(all);
  const weeks = sessionsPerWeek(all, addDays(today(), -182), today());
  const week = weeks[picked ?? weeks.length - 1];
  const shown = [...sessions].reverse().slice(0, limit);
  return (
    <Screen title="History" action={<a className="btn small" href="#/history/log">Log past</a>}>
      <Calendar sessions={sessions} />
      {sessions.length ? <>
        <section className="rule"><h3>Sessions per week</h3>
          {week && <><p className="readout"><strong>{week.count}</strong> in the week of {formatDate(week.week, false)}</p>
            <Chart label={`Sessions per week over ${plural(weeks.length, 'week')}`} height={130} zero x={weeks.map((w) => chartTime(w.week))} series={[{ label: 'Sessions', color: ACCENT, bars: true, values: weeks.map((w) => w.count) }]} selected={picked} onSelect={setPicked} /></>}
        </section>
        <section className="rule"><h3>Timeline</h3>
          {shown.map((s, i) => <div key={s.id}>{s.date.slice(0, 7) !== shown[i - 1]?.date.slice(0, 7) && <h4>{formatMonth(s.date)}</h4>}<SessionRow s={s} /></div>)}
          {limit < sessions.length && <button className="btn" onClick={() => setLimit(limit + 40)}>Show older sessions</button>}
        </section>
      </> : <p className="empty">No sessions yet. Finished workouts appear here. To add one from your notes, tap Log past.</p>}
    </Screen>
  );
};

export const LogPast = () => {
  const routines = useRoutines()?.filter((r) => !r.archived), settings = useSettings(), active = useActive(), sessions = useSessions();
  const [date, setDate] = useState('');
  const [routineId, setRoutineId] = useState<string | null>(null);
  const [bw, setBw] = useState<number | null | undefined>(undefined);
  if (!routines || !settings || active === undefined || !sessions) return null;
  if (active) return <Screen title="Log a past workout" back="/history"><p className="notice">Finish or discard your current {active.routineName} workout first.</p><a className="btn primary" href="#/workout">Go to workout</a></Screen>;
  // Suggest the bodyweight recorded closest to that date.
  const nearest = date ? completedSessions(sessions).sort((a, b) => Math.abs(dayNumber(a.date) - dayNumber(date)) - Math.abs(dayNumber(b.date) - dayNumber(date)))[0]?.bodyweight : undefined;
  const weight = bw === undefined ? (nearest ?? settings.bodyweight) : bw;
  const ok = isValidDate(date) && date <= today() && routineId && weight !== null && weight >= 20 && weight <= 400;
  return (
    <Screen title="Log a past workout" back="/history" footer={<button className="btn primary big" disabled={!ok} onClick={async () => { await startWorkout(routineId!, weight!, { date }); go('/workout', true); }}>Continue</button>}>
      <div className="stack">
        <label className="field">Date<input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <div className="field"><label htmlFor="past-bw">Bodyweight that day</label><NumberInput id="past-bw" decimal label="Bodyweight that day" unit="kg" value={weight} onChange={setBw} className="weight" /></div>
        <div className="field"><span>Routine</span>
          {routines.map((r) => <button key={r.id} className="row" aria-pressed={r.id === routineId} onClick={() => setRoutineId(r.id)}><MarkerIcon marker={r.marker} /><span className="grow">{r.name}</span></button>)}</div>
      </div>
    </Screen>
  );
};
