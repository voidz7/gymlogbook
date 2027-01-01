import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { toDateString, today } from '../calc/dates.ts';
import { archiveRoutine, deleteUnusedExercise, exerciseHasHistory, newId, patchSettings } from '../db/actions.ts';
import { createBackup, createCsv } from '../db/backup.ts';
import { db } from '../db/db.ts';
import { muscleName, type Routine } from '../types.ts';
import { ask, IconButton, MARKER_SHAPES, MarkerIcon, NumberInput, Screen, Sheet, toast } from '../ui/components.tsx';
import { blankExercise, ExerciseForm, ExercisePicker } from '../ui/ExerciseForm.tsx';
import { ago, formatDate, plural } from '../ui/format.ts';
import { go, useActive, useExercises, useRoutines, useSettings } from '../ui/hooks.ts';
import { requestPersistence } from '../ui/pwa.ts';
import { RestoreButton } from '../ui/Restore.tsx';
import { UpdateNotice } from './Today.tsx';

declare const __APP_VERSION__: string;
const LinkRow = ({ href, title, sub }: { href: string; title: string; sub?: string | undefined }) => <a className="row chevron" href={`#${href}`}><span className="grow">{title}{sub && <small>{sub}</small>}</span></a>;

export const SettingsHome = () => {
  const settings = useSettings(), routines = useRoutines(), exercises = useExercises();
  const [bw, setBw] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => { if (settings) setBw(settings.bodyweight); }, [settings?.bodyweight]);
  useEffect(() => { void requestPersistence().then(setPersisted); }, []);
  if (!settings || !routines || !exercises) return null;
  const name = (id: string) => routines.find((r) => r.id === id)?.name ?? '?';
  return (
    <Screen title="Settings">
      <UpdateNotice />
      <div className="field row-between"><label htmlFor="set-bw">Current bodyweight</label>
        <NumberInput id="set-bw" decimal label="Current bodyweight" unit="kg" value={bw} onChange={(v) => { setBw(v); if (v !== null && v >= 20 && v <= 400) void patchSettings({ bodyweight: v }); }} /></div>
      <p className="muted">Used for new workouts. Past sessions keep the bodyweight they were logged with.</p>
      <div className="rule">
        <LinkRow href="/settings/split" title="Split order" sub={settings.split.map(name).join(', ') || 'Empty'} />
        <LinkRow href="/settings/routines" title="Routines" sub={routines.filter((r) => !r.archived).map((r) => r.name).join(', ')} />
        <LinkRow href="/settings/exercises" title="Exercises" sub={`${exercises.filter((e) => !e.archived).length} active`} />
        <LinkRow href="/settings/backup" title="Backup, restore and CSV" sub={settings.lastBackupAt ? `Last backup ${ago(toDateString(new Date(settings.lastBackupAt)))}` : 'No backup yet'} />
        <LinkRow href="/settings/install" title="Install on iPhone" />
      </div>
      <p className="muted small-print">Version {__APP_VERSION__}. {persisted === true ? 'Storage is protected from automatic clearing.' : persisted === false ? 'The browser has not guaranteed permanent storage, so keep regular backups.' : ''} Everything stays on this device.</p>
    </Screen>
  );
};

export const ExerciseList = () => {
  const all = useExercises();
  const [q, setQ] = useState('');
  if (!all) return null;
  const match = all.filter((e) => `${e.name} ${muscleName(e.primary)}`.toLowerCase().includes(q.trim().toLowerCase()));
  const rows = (archived: boolean) => match.filter((e) => e.archived === archived).map((e) => <LinkRow key={e.id} href={`/settings/exercise/${e.id}`} title={e.name} sub={[muscleName(e.primary), e.unilateral && 'left and right', e.loadType === 'bodyweight' && 'bodyweight'].filter(Boolean).join(', ')} />);
  const archived = rows(true);
  return (
    <Screen title="Exercises" back="/settings" action={<a className="btn small" href="#/settings/exercise/new">New</a>}>
      <div className="search"><input type="search" placeholder="Search name or muscle" aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {rows(false)}
      {archived.length > 0 && <section className="rule"><h3>Archived</h3>{archived}</section>}
      {!match.length && <p className="empty">No exercises match “{q}”.</p>}
    </Screen>
  );
};

export const EditExercise = ({ id }: { id: string | undefined }) => {
  const isNew = !id || id === 'new';
  const [blank] = useState(() => blankExercise());
  const ex = useLiveQuery(async () => (isNew ? blank : (await db.exercises.get(id)) ?? null), [id]);
  const history = useLiveQuery(() => (isNew ? false : exerciseHasHistory(id)), [id]);
  if (ex === undefined || history === undefined) return null;
  if (!ex) return <Screen title="Exercise" back="/settings/exercises"><p className="empty">This exercise no longer exists.</p></Screen>;
  return (
    <Screen title={isNew ? 'New exercise' : 'Edit exercise'} back="/settings/exercises">
      <ExerciseForm initial={ex} isNew={isNew} onSaved={() => { toast(isNew ? 'Exercise created' : 'Exercise saved'); go('/settings/exercises', true); }} />
      {!isNew && <div className="stack rule">
        <p className="muted">{history ? 'Past sessions keep the name and details they were logged with. Muscle changes apply to all progress charts.' : 'This exercise has no history yet.'}</p>
        {history && <a className="btn" href={`#/progress/exercise/${ex.id}`}>View progress</a>}
        {ex.archived ? <button className="btn" onClick={async () => { await db.exercises.update(ex.id, { archived: false }); toast('Exercise restored'); }}>Unarchive</button>
          : <button className="btn" onClick={async () => { if (await ask({ title: `Archive ${ex.name}?`, body: <p>It will be left out of new workouts. Its history stays, and you can unarchive it at any time.</p>, confirm: 'Archive' })) { await db.exercises.update(ex.id, { archived: true }); toast('Exercise archived'); } }}>Archive</button>}
        {!history && <button className="btn danger-text" onClick={async () => { if (await ask({ title: `Delete ${ex.name}?`, body: <p>It has never been logged. It will also be removed from your routines.</p>, confirm: 'Delete exercise', danger: true })) { await deleteUnusedExercise(ex.id); go('/settings/exercises', true); } }}>Delete</button>}
      </div>}
    </Screen>
  );
};

export const RoutineList = () => {
  const routines = useRoutines(), settings = useSettings();
  if (!routines || !settings) return null;
  const create = async () => {
    const r: Routine = { id: newId(), name: 'New routine', marker: { letter: 'N', shape: MARKER_SHAPES[routines.filter((x) => !x.archived).length % 4]! }, items: [], archived: false };
    await db.routines.add(r);
    go(`/settings/routine/${r.id}`);
  };
  const archived = routines.filter((r) => r.archived);
  return (
    <Screen title="Routines" back="/settings" action={<button className="btn small" onClick={create}>New</button>}>
      {routines.filter((r) => !r.archived).map((r) => <a key={r.id} className="row chevron" href={`#/settings/routine/${r.id}`}><MarkerIcon marker={r.marker} /><span className="grow">{r.name}<small>{plural(r.items.length, 'exercise')}{settings.split.includes(r.id) ? '' : ', not in your split'}</small></span></a>)}
      {archived.length > 0 && <section className="rule"><h3>Archived</h3>{archived.map((r) => <div key={r.id} className="row"><span className="grow">{r.name}</span><button className="btn small" onClick={() => db.routines.update(r.id, { archived: false })}>Restore</button></div>)}</section>}
    </Screen>
  );
};

const swap = <T,>(list: T[], a: number, b: number): T[] => { const l = [...list]; [l[a], l[b]] = [l[b]!, l[a]!]; return l; };

export const EditRoutine = ({ id }: { id: string }) => {
  const routine = useLiveQuery(async () => (await db.routines.get(id)) ?? null, [id]), exercises = useExercises();
  const [name, setName] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  if (routine === undefined || !exercises) return null;
  if (!routine || routine.archived) return <Screen title="Routine" back="/settings/routines"><p className="empty">This routine is archived or no longer exists.</p></Screen>;
  const save = (p: Partial<Routine>) => db.routines.update(id, p);
  const setItem = (i: number, sets: number) => save({ items: routine.items.map((x, n) => (n === i ? { ...x, sets } : x)) });
  return (
    <Screen title={routine.name} back="/settings/routines">
      <label className="field">Name<input value={name ?? routine.name} maxLength={40} autoComplete="off" onChange={(e) => { setName(e.target.value); if (e.target.value.trim()) void save({ name: e.target.value.trim() }); }} onBlur={() => setName(null)} /></label>
      <div className="field"><span>Calendar marker</span>
        <div className="markers"><input aria-label="Marker letter" value={routine.marker.letter} maxLength={1} autoCapitalize="characters" autoComplete="off" onFocus={(e) => e.target.select()} onChange={(e) => save({ marker: { ...routine.marker, letter: e.target.value.trim().toUpperCase() } })} />
          {MARKER_SHAPES.map((shape) => <button key={shape} type="button" aria-label={`${shape} marker`} aria-pressed={routine.marker.shape === shape} onClick={() => save({ marker: { ...routine.marker, shape } })}><MarkerIcon marker={{ ...routine.marker, shape }} /></button>)}</div></div>
      <section className="rule"><h3>Exercises and default sets</h3>
        {routine.items.map((item, i) => { const ex = exercises.find((e) => e.id === item.exerciseId); const n = ex?.name ?? 'Missing exercise'; return (
          <div key={item.id} className="item">
            <div className="item-head"><span className="grow">{i + 1}. {n}{ex?.archived && <small>Archived, so left out of new workouts</small>}</span><IconButton icon="close" label={`Remove ${n}`} onClick={async () => { if (await ask({ title: `Remove ${n} from ${routine.name}?`, body: <p>Its past sessions and progress stay. You can add it back at any time.</p>, confirm: 'Remove' })) await save({ items: routine.items.filter((x) => x.id !== item.id) }); }} /></div>
            <div className="item-tools">
              <IconButton icon="up" label={`Move ${n} up`} disabled={i === 0} onClick={() => save({ items: swap(routine.items, i, i - 1) })} />
              <IconButton icon="down" label={`Move ${n} down`} disabled={i === routine.items.length - 1} onClick={() => save({ items: swap(routine.items, i, i + 1) })} />
              <span className="stepper"><IconButton icon="minus" label={`Fewer sets of ${n}`} disabled={item.sets <= 1} onClick={() => setItem(i, item.sets - 1)} /><strong>{plural(item.sets, 'set')}</strong><IconButton icon="plus" label={`More sets of ${n}`} disabled={item.sets >= 10} onClick={() => setItem(i, item.sets + 1)} /></span>
            </div>
          </div>); })}
        {!routine.items.length && <p className="empty">No exercises yet.</p>}
        <button className="btn primary" onClick={() => setAdding(true)}>Add exercise</button>
      </section>
      <div className="rule"><button className="btn danger-text" onClick={async () => { if (await ask({ title: `Archive ${routine.name}?`, body: <p>It leaves your split and the routine list. Past sessions stay, and you can restore it from Routines.</p>, confirm: 'Archive routine' })) { await archiveRoutine(id); go('/settings/routines', true); } }}>Archive routine</button></div>
      {adding && <ExercisePicker title={`Add to ${routine.name}`} exclude={routine.items.map((i) => i.exerciseId)} onClose={() => setAdding(false)} onPick={async (ex) => { await save({ items: [...routine.items, { id: newId(), exerciseId: ex.id, sets: 1 }] }); setAdding(false); }} />}
    </Screen>
  );
};

export const SplitEditor = () => {
  const settings = useSettings(), routines = useRoutines();
  const [adding, setAdding] = useState(false);
  if (!settings || !routines) return null;
  const { split } = settings, save = (s: string[]) => patchSettings({ split: s });
  const find = (id: string) => routines.find((r) => r.id === id);
  return (
    <Screen title="Split order" back="/settings">
      <p className="muted">These repeat in order. The next workout follows the last one you finished, whatever the day.</p>
      {split.map((id, i) => { const r = find(id); return r && (
        <div key={`${id}-${i}`} className="row"><MarkerIcon marker={r.marker} /><span className="grow">{r.name}</span>
          <IconButton icon="up" label={`Move ${r.name} up`} disabled={i === 0} onClick={() => save(swap(split, i, i - 1))} />
          <IconButton icon="down" label={`Move ${r.name} down`} disabled={i === split.length - 1} onClick={() => save(swap(split, i, i + 1))} />
          <IconButton icon="close" label={`Remove ${r.name} from split`} onClick={() => save(split.filter((_, n) => n !== i))} /></div>); })}
      {!split.length && <p className="empty">Your split is empty, so Today can’t suggest a routine.</p>}
      <div className="stack actions"><button className="btn primary" onClick={() => setAdding(true)}>Add routine</button><a className="btn" href="#/settings/routines">Create or edit routines</a></div>
      {adding && <Sheet title="Add to split" onClose={() => setAdding(false)}>{routines.filter((r) => !r.archived).map((r) => <button key={r.id} className="row" onClick={() => { void save([...split, r.id]); setAdding(false); }}><MarkerIcon marker={r.marker} /><span className="grow">{r.name}</span></button>)}</Sheet>}
    </Screen>
  );
};

/** Opens the iPhone share sheet, or downloads where sharing files isn't supported. Resolves false if cancelled. */
const shareFile = async (name: string, text: string, type: string): Promise<boolean> => {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if ((e as Error).name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return true;
};

export const BackupSettings = () => {
  const settings = useSettings(), active = useActive();
  // Prepared in advance: iPhone only opens the share sheet directly from a tap.
  const files = useLiveQuery(async () => ({ backup: await createBackup(), csv: createCsv(await db.sessions.toArray()) }));
  if (!settings || active === undefined) return null;
  const last = settings.lastBackupAt ? toDateString(new Date(settings.lastBackupAt)) : null;
  return (
    <Screen title="Backup" back="/settings">
      <div className="stack">
        <p>This phone has the only copy of your workouts. Save a backup to Files or iCloud Drive every week or so.</p>
        <p>Last backup: <strong>{last ? `${formatDate(last)}, ${ago(last)}` : 'never'}</strong></p>
        <button className="btn primary" disabled={!files} onClick={async () => {
          const at = Date.now();
          if (await shareFile(`gymlogbook-backup-${today()}.json`, JSON.stringify({ ...files!.backup, exportedAt: new Date(at).toISOString() }), 'application/json')) { await patchSettings({ lastBackupAt: at, backupReminderDismissedAt: null }); toast('Backup exported'); }
        }}>Export backup</button>
      </div>
      <div className="stack rule"><h3>Restore</h3>
        <p className="muted">Replaces everything on this phone with a backup file. You’ll see what’s in the file before anything changes.</p>
        {active && <p className="notice">Finish or discard your current workout before restoring.</p>}
        <RestoreButton disabled={!!active} onDone={() => go('/', true)} /></div>
      <div className="stack rule"><h3>Spreadsheet</h3>
        <p className="muted">One row per set, for Numbers or Excel. A CSV can’t be restored, so it isn’t a backup.</p>
        <button className="btn" disabled={!files} onClick={() => shareFile(`gymlogbook-sets-${today()}.csv`, files!.csv, 'text/csv')}>Export CSV</button></div>
    </Screen>
  );
};
