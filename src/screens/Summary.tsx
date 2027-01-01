import { previousPerformance } from '../calc/progress.ts';
import { bestScore, topSet } from '../calc/strength.ts';
import type { Session } from '../types.ts';
import { Screen } from '../ui/components.tsx';
import { formatDate, formatDuration, formatSet, pct, plural } from '../ui/format.ts';
import { go, useSessions } from '../ui/hooks.ts';

/** Each exercise beside the previous time it was done. */
export const Comparison = ({ session, sessions, link = false }: { session: Session; sessions: Session[]; link?: boolean }) => (
  <div>{session.exercises.map((e) => {
    const prev = previousPerformance(e.exerciseId, sessions, session);
    const now = bestScore(e.sets, e, session.bodyweight), top = topSet(e.sets, e);
    if (!now || !top) return null;
    const delta = prev ? (now.score / prev.best.score - 1) * 100 : null;
    const body = <>
      <span className="grow">{e.name}<small>{formatSet(top, e.loadType)}{prev ? `, was ${formatSet(prev.top, prev.snapshot.loadType)}` : ''}</small></span>
      <span className="delta">{delta === null ? <small>First time</small> : <>{Math.abs(delta) < 0.05 ? 'Same' : pct(delta)}</>}</span>
    </>;
    return link ? <a key={e.id} className="row" href={`#/progress/exercise/${e.exerciseId}`}>{body}</a> : <div key={e.id} className="row">{body}</div>;
  })}</div>
);

export const Summary = ({ id }: { id: string }) => {
  const sessions = useSessions();
  const s = sessions?.find((x) => x.id === id);
  if (!sessions) return null;
  if (!s) return <Screen title="Workout" back="/"><p className="empty">This workout no longer exists.</p></Screen>;
  const sets = s.exercises.reduce((a, e) => a + e.sets.length, 0);
  return (
    <Screen title={`${s.routineName} saved`} footer={<button className="btn primary big" onClick={() => go('/', true)}>Done</button>}>
      <p className="muted">{formatDate(s.date)}</p>
      <div className="stats">
        {s.startedAt !== null && s.endedAt !== null && <div><strong>{formatDuration(s.endedAt - s.startedAt)}</strong><span>Duration</span></div>}
        <div><strong>{sets}</strong><span>{sets === 1 ? 'Set' : 'Sets'} completed</span></div>
        <div><strong>{s.exercises.length}</strong><span>{plural(s.exercises.length, 'Exercise').replace(/^\S+ /, '')}</span></div>
      </div>
      <h3>Compared with last time</h3>
      <p className="muted">Top set, and change in estimated strength from your best set.</p>
      <Comparison session={s} sessions={sessions} />
    </Screen>
  );
};
