import { useCallback, useEffect, useRef, useState } from 'react';
import { previousPerformance } from '../calc/progress.ts';
import { isSetComplete, isSetTouched } from '../calc/strength.ts';
import { addExerciseToday, deleteSession, emptySet, finishWorkout, patchSettings, replaceSession, setRoutineDefault, swapExercise, updateSession, activeSession } from '../db/actions.ts';
import { db } from '../db/db.ts';
import type { Session, SessionExercise } from '../types.ts';
import { ask, Icon, IconButton, Screen, Sheet, toast } from '../ui/components.tsx';
import { ExercisePicker } from '../ui/ExerciseForm.tsx';
import { ago, formatDate, plural } from '../ui/format.ts';
import { go, useRoutines, useSessions } from '../ui/hooks.ts';
import { SetRow } from '../ui/SetRow.tsx';

export type ExerciseStatus = 'done' | 'partial' | 'skipped' | 'todo';
export const exerciseStatus = (e: SessionExercise): ExerciseStatus => {
  const done = e.sets.filter((s) => isSetComplete(s, e)).length;
  return done > 0 && done === e.sets.length ? 'done' : e.skipped ? 'skipped' : done > 0 || e.sets.some(isSetTouched) ? 'partial' : 'todo';
};
const STATUS_TEXT: Record<ExerciseStatus, string> = { done: 'Done', partial: 'Started', skipped: 'Skipped', todo: 'Not done' };

/** What finishing now would leave out, in words. */
export const describeUnfinished = (s: Session): string[] => s.exercises.flatMap((e) => {
  const open = e.sets.filter((set) => !isSetComplete(set, e));
  if (!open.length || (e.skipped && !open.some(isSetTouched))) return [];
  const started = open.filter(isSetTouched);
  if (!started.length) return [`${e.name}: ${plural(open.length, 'empty set')}`];
  return started.map((set) => {
    const oneSided = 'left' in set && (set.left.reps ? 1 : 0) + (set.right.reps ? 1 : 0) === 1;
    const why = oneSided ? `only the ${'left' in set && set.left.reps ? 'left' : 'right'} side has reps` : set.weight === null && e.loadType === 'external' ? 'weight is missing' : 'reps are missing';
    return `${e.name}, set ${e.sets.indexOf(set) + 1}: ${why}`;
  });
});

const SetupNote = ({ note, onSave }: { note: string; onSave: (n: string) => void }) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(note);
  useEffect(() => { const t = ref.current!; t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; }, [text]);
  return <label className="setup"><span>Setup</span><textarea ref={ref} rows={1} value={text} placeholder="Add a permanent note" onChange={(e) => { setText(e.target.value); onSave(e.target.value); }} /></label>;
};

export const Workout = () => {
  const [session, setSession] = useState<Session | null>(null);
  const current = useRef<Session | null>(null);
  const sessions = useSessions(), routines = useRoutines();
  const [sheet, setSheet] = useState<'list' | 'swap' | 'add' | null>(null);

  const show = (s: Session | null) => { current.current = s; setSession(s); };
  const reload = useCallback(async () => { const s = await activeSession(); if (s) show(s); else go('/', true); }, []);
  /** Updates the screen at once and writes the whole session to the database in the same step. */
  const change = (edit: (s: Session) => void) => {
    const s = structuredClone(current.current!);
    edit(s);
    show(s);
    replaceSession(s).catch(() => ask({ title: 'Your last change was not saved', body: <p>The phone may be out of storage. Free some space, then enter it again.</p>, confirm: 'OK', cancel: 'Close' }));
  };

  useEffect(() => {
    void reload().then(() => { if (current.current && !current.current.onScreen) change((s) => { s.onScreen = true; }); });
    return () => { const s = current.current; if (s) void updateSession(s.id, (x) => { x.onScreen = false; }); };
  }, []);
  const index = session ? Math.min(session.currentIndex, Math.max(session.exercises.length - 1, 0)) : 0;
  const entryId = session?.exercises[index]?.id;
  useEffect(() => { document.querySelector('.body')?.scrollTo(0, 0); }, [entryId]);

  if (!session || !sessions || !routines) return null;
  const ex = session.exercises[index];
  const total = session.exercises.length;
  const doneCount = session.exercises.filter((e) => exerciseStatus(e) === 'done').length;
  const jump = (i: number) => { (document.activeElement as HTMLElement | null)?.blur(); change((s) => { s.currentIndex = i; }); setSheet(null); };

  const discard = async () => {
    if (!(await ask({ title: 'Discard this workout?', body: <p>Everything entered in this workout will be deleted. This can’t be undone.</p>, confirm: 'Discard workout', cancel: 'Keep it', danger: true }))) return;
    await deleteSession(session.id);
    current.current = null;
    go('/', true);
  };
  const finish = async () => {
    setSheet(null);
    const s = current.current!;
    if (!s.exercises.some((e) => e.sets.some((set) => isSetComplete(set, e)))) return discard();
    const open = describeUnfinished(s);
    if (open.length && !(await ask({
      title: 'Finish with unfilled sets?', confirm: 'Finish workout', cancel: 'Keep logging',
      body: <><p>Only completed sets will be saved. These will be left out:</p><ul className="plain">{open.slice(0, 8).map((t) => <li key={t}>{t}</li>)}{open.length > 8 && <li>and {open.length - 8} more</li>}</ul></>,
    }))) return;
    await finishWorkout(s.id);
    current.current = null;
    if (s.source === 'live') await patchSettings({ bodyweight: s.bodyweight });
    go(`/summary/${s.id}`, true);
  };

  const edit = (f: (e: SessionExercise) => void) => change((s) => {
    const e = s.exercises[index]!;
    f(e);
    if (e.firstLoggedAt === null && e.sets.some((set) => isSetComplete(set, e))) { e.firstLoggedAt = Date.now(); e.skipped = false; }
  });
  const removeSet = async () => {
    const last = ex!.sets.at(-1)!;
    if (isSetTouched(last) && !(await ask({ title: `Remove set ${ex!.sets.length}?`, body: <p>The numbers you entered for it will be deleted.</p>, confirm: 'Remove set', danger: true }))) return;
    edit((e) => { e.sets.pop(); });
  };

  const list = sheet === 'list' && (
    <Sheet full title={`${doneCount} of ${total} done`} onClose={() => setSheet(null)}>
      {session.exercises.map((e, i) => { const st = exerciseStatus(e); return (
        <button key={e.id} className="row" aria-current={i === index || undefined} onClick={() => jump(i)}>
          <span className={`status ${st}`} aria-hidden="true">{st === 'done' ? <Icon name="check" size={20} /> : i + 1}</span>
          <span className="grow">{e.name}<small>{STATUS_TEXT[st]}{st === 'partial' || st === 'done' ? `, ${e.sets.filter((x) => isSetComplete(x, e)).length} of ${plural(e.sets.length, 'set')}` : ''}</small></span>
        </button>); })}
      <div className="stack actions">
        <button className="btn" onClick={() => setSheet('add')}>Add another exercise</button>
        <button className="btn primary" onClick={finish}>Finish workout</button>
        <button className="btn danger-text" onClick={discard}>Discard workout</button>
      </div>
    </Sheet>
  );
  const picker = (sheet === 'swap' || sheet === 'add') && (
    <ExercisePicker title={sheet === 'swap' ? `Swap ${ex?.name}` : 'Add exercise today'} exclude={session.exercises.map((e) => e.exerciseId)} onClose={() => setSheet(null)}
      onPick={async (picked) => {
        if (sheet === 'swap') await swapExercise(session.id, index, picked); else await addExerciseToday(session.id, picked);
        setSheet(null);
        await reload();
      }} />
  );

  if (!ex) return <Screen title={session.routineName} back="/"><p className="empty">There are no exercises in this workout.</p><button className="btn primary" onClick={() => setSheet('add')}>Add exercise</button>{picker}</Screen>;

  const last = previousPerformance(ex.exerciseId, sessions, session);
  const routineItem = routines.find((r) => r.id === session.routineId)?.items.find((i) => i.exerciseId === ex.exerciseId);
  const isLast = index === total - 1;

  return (
    <Screen className="workout" title={<span className="position">{index + 1} of {total}<small>{session.routineName}{session.source === 'past' ? `, ${formatDate(session.date)}` : ''}</small></span>} back="/"
      action={<button className="btn small quiet" onClick={finish}>Finish</button>}
      footer={<>
        <IconButton icon="back" label="Previous exercise" className="nav" disabled={index === 0} onClick={() => jump(index - 1)} />
        <button className="btn list-btn" onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); setSheet('list'); }} aria-label={`All exercises, ${doneCount} of ${total} done`}><Icon name="list" />{doneCount}/{total}</button>
        {isLast ? <button className="btn primary nav-next" onClick={finish}>Finish</button>
          : <button className="btn primary nav-next" onClick={() => jump(index + 1)}>Next<Icon name="next" /></button>}
      </>}>
      <h2 className="ex-name">{ex.name}</h2>
      {ex.skipped && <p className="notice row-between"><span>Skipped today</span><button className="btn small" onClick={() => edit((e) => { e.skipped = false; })}>Undo</button></p>}
      <SetupNote key={`note-${ex.id}`} note={ex.setupNote} onSave={(n) => { change((s) => { for (const e of s.exercises) if (e.exerciseId === ex.exerciseId) e.setupNote = n; }); void db.exercises.update(ex.exerciseId, { setupNote: n }); }} />
      <p className="last-when">{last ? <>Last time: <strong>{formatDate(last.date)}</strong>, {ago(last.date)}{last.routineName !== session.routineName ? `, ${last.routineName}` : ''}</> : 'First time logging this exercise'}</p>
      {ex.sets.map((set, i) => (
        <SetRow key={set.id} set={set} number={i + 1} loadType={ex.loadType}
          last={last?.sets[i] && { set: last.sets[i]!, loadType: last.snapshot.loadType }}
          onChange={(f) => edit((e) => { f(e.sets[i]!); })} />
      ))}
      <div className="two">
        <button className="btn" disabled={ex.sets.length <= 1} onClick={removeSet}><Icon name="minus" />Remove set</button>
        <button className="btn" onClick={() => edit((e) => { e.sets.push(emptySet(e.unilateral)); })}><Icon name="plus" />Add set</button>
      </div>
      {routineItem && routineItem.sets !== ex.sets.length && (
        <p className="today-only"><span>{plural(ex.sets.length, 'set')} today only.</span>
          <button className="link" onClick={async () => { await setRoutineDefault(session.routineId!, ex.exerciseId, ex.sets.length); toast(`${session.routineName} updated`); }}>Make {ex.sets.length} the default in {session.routineName}</button></p>
      )}
      <div className="three rule">
        <button className="btn quiet" onClick={() => { change((s) => { s.exercises[index]!.skipped = true; if (!isLast) s.currentIndex = index + 1; }); }}>Skip</button>
        <button className="btn quiet" onClick={() => setSheet('swap')}>Swap</button>
        <button className="btn quiet" onClick={() => setSheet('add')}>Add exercise</button>
      </div>
      {list}{picker}
    </Screen>
  );
};
