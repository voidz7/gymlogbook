import { useEffect, useState } from 'react';
import { isValidDate, today } from '../calc/dates.ts';
import { isSetComplete } from '../calc/strength.ts';
import { deleteSession, emptySet, pruneSession, replaceSession, snapshotExercise } from '../db/actions.ts';
import type { Session, SetEntry } from '../types.ts';
import { ask, Icon, IconButton, NumberInput, Screen, toast } from '../ui/components.tsx';
import { ExercisePicker } from '../ui/ExerciseForm.tsx';
import { formatDate, formatDuration, formatSet, formatSetRir, num, plural } from '../ui/format.ts';
import { go, useSessions } from '../ui/hooks.ts';
import { SetRow } from '../ui/SetRow.tsx';
import { describeUnfinished } from './Workout.tsx';

const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export const SetList = ({ sets, loadType }: { sets: SetEntry[]; loadType: 'external' | 'bodyweight' }) => (
  <ul className="sets">{sets.map((s) => <li key={s.id}><strong>{formatSet(s, loadType)}</strong><span>{formatSetRir(s)}</span></li>)}</ul>
);

const Missing = () => <Screen title="Session" back="/history"><p className="empty">This session no longer exists.</p></Screen>;

export const SessionDetail = ({ id }: { id: string }) => {
  const sessions = useSessions();
  if (!sessions) return null;
  const s = sessions.find((x) => x.id === id);
  if (!s || s.status !== 'completed') return <Missing />;
  const remove = async () => {
    if (!(await ask({ title: 'Delete this session?', body: <p>{s.routineName} on {formatDate(s.date)}, with {plural(s.exercises.reduce((a, e) => a + e.sets.length, 0), 'set')}, will be deleted and removed from your progress. This can’t be undone.</p>, confirm: 'Delete session', danger: true }))) return;
    await deleteSession(id);
    toast('Session deleted');
    go('/history', true);
  };
  return (
    <Screen title={s.routineName} back="/history" action={<a className="btn small" href={`#/history/${id}/edit`}>Edit</a>}>
      <p>{formatDate(s.date)}{s.source === 'baseline' ? ' · Baseline' : ''}</p>
      <p className="muted">{s.startedAt !== null && s.endedAt !== null ? `${clock(s.startedAt)} to ${clock(s.endedAt)}, ${formatDuration(s.endedAt - s.startedAt)}. ` : ''}Bodyweight {num(s.bodyweight)} kg.</p>
      {s.exercises.map((e) => <section key={e.id} className="rule"><h3><a href={`#/progress/exercise/${e.exerciseId}`}>{e.name}</a></h3><SetList sets={e.sets} loadType={e.loadType} /></section>)}
      <div className="rule"><button className="btn danger-text" onClick={remove}>Delete session</button></div>
    </Screen>
  );
};

/** Edits a copy. The saved session changes only when you tap Save. */
export const EditSession = ({ id }: { id: string }) => {
  const sessions = useSessions();
  const original = sessions?.find((x) => x.id === id);
  const [draft, setDraft] = useState<Session | null>(null);
  const [bw, setBw] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => { if (original && !draft) { setDraft(structuredClone(original)); setBw(original.bodyweight); } }, [original]);
  if (!sessions) return null;
  if (!original || original.status !== 'completed') return <Missing />;
  if (!draft) return null;
  const edit = (f: (s: Session) => void) => setDraft((d) => { const c = structuredClone(d!); f(c); return c; });
  const valid = isValidDate(draft.date) && draft.date <= today() && bw !== null && bw >= 20 && bw <= 400;
  const dirty = JSON.stringify({ ...draft, bodyweight: bw }) !== JSON.stringify(original);
  const leave = async () => { if (!dirty || (await ask({ title: 'Discard your changes?', confirm: 'Discard changes', cancel: 'Keep editing', danger: true }))) go(`/history/${id}`, true); };
  const save = async () => {
    const s = { ...structuredClone(draft), bodyweight: bw! };
    const open = describeUnfinished(s);
    if (!s.exercises.some((e) => e.sets.some((x) => isSetComplete(x, e)))) { await ask({ title: 'Nothing to save', body: <p>A session needs at least one completed set. To remove the whole session, go back and choose Delete.</p>, confirm: 'OK', cancel: 'Close' }); return; }
    if (open.length && !(await ask({ title: 'Save without unfilled sets?', body: <ul className="plain">{open.map((t) => <li key={t}>{t}</li>)}</ul>, confirm: 'Save', cancel: 'Keep editing' }))) return;
    // Move the clock times along with the date, keeping the duration.
    if (s.date !== original.date && s.startedAt !== null) {
      const [y, m, d] = s.date.split('-').map(Number), start = new Date(s.startedAt), span = (s.endedAt ?? s.startedAt) - s.startedAt;
      start.setFullYear(y!, m! - 1, d!);
      s.startedAt = start.getTime(); s.endedAt = s.endedAt === null ? null : s.startedAt + span;
    }
    pruneSession(s);
    await replaceSession(s);
    toast('Session updated');
    go(`/history/${id}`, true);
  };
  return <>
    <header className="top"><IconButton icon="back" label="Back" onClick={leave} /><h1>Edit {draft.routineName}</h1></header>
    <main className="body">
      <div className="two">
        <label className="field">Date<input type="date" max={today()} value={draft.date} onChange={(e) => edit((s) => { s.date = e.target.value; })} /></label>
        <div className="field"><label htmlFor="edit-bw">Bodyweight</label><NumberInput id="edit-bw" decimal label="Bodyweight" unit="kg" value={bw} onChange={setBw} /></div>
      </div>
      {draft.exercises.map((e, i) => (
        <section key={e.id} className="rule" aria-label={e.name}>
          <h3>{e.name}</h3>
          {e.sets.map((set, n) => <SetRow key={set.id} set={set} number={n + 1} loadType={e.loadType} onChange={(f) => edit((s) => { f(s.exercises[i]!.sets[n]!); })} onRemove={() => edit((s) => { s.exercises[i]!.sets.splice(n, 1); })} />)}
          {!e.sets.length && <p className="muted">No sets. This exercise will be removed when you save.</p>}
          <button className="btn" onClick={() => edit((s) => { s.exercises[i]!.sets.push(emptySet(e.unilateral)); })}><Icon name="plus" />Add set</button>
        </section>
      ))}
      <div className="rule"><button className="btn" onClick={() => setAdding(true)}>Add exercise</button></div>
      {adding && <ExercisePicker title="Add exercise" exclude={draft.exercises.map((e) => e.exerciseId)} onClose={() => setAdding(false)} onPick={(ex) => { edit((s) => { s.exercises.push(snapshotExercise(ex, 1)); }); setAdding(false); }} />}
    </main>
    <footer className="foot"><button className="btn" onClick={leave}>Cancel</button><button className="btn primary nav-next" disabled={!valid} onClick={save}>Save</button></footer>
  </>;
};
