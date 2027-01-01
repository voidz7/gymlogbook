import { useEffect, useState } from 'react';
import { nextSplitIndex } from '../calc/split.ts';
import { completedSessions } from '../calc/progress.ts';
import { patchSettings, startWorkout } from '../db/actions.ts';
import { backupReminderDue } from '../db/backup.ts';
import { MarkerIcon, NumberInput, Screen, Sheet } from '../ui/components.tsx';
import { ago, formatDate, formatDuration, plural } from '../ui/format.ts';
import { go, updateReady, useActive, useRoutines, useSessions, useSettings } from '../ui/hooks.ts';
import { applyUpdate, isStandalone } from '../ui/pwa.ts';
import { isSample } from '../db/db.ts';
import { exerciseStatus } from './Workout.tsx';

export const UpdateNotice = () => {
  const ready = updateReady.use(), active = useActive();
  if (!ready || active !== null) return null;
  return <div className="notice row-between"><span>A new version is ready.</span><button className="btn small" onClick={applyUpdate}>Update</button></div>;
};

export const Today = () => {
  const settings = useSettings(), sessions = useSessions(), routines = useRoutines(), active = useActive();
  const [chosen, setChosen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [bw, setBw] = useState<number | null>(null);
  useEffect(() => { if (settings) setBw(settings.bodyweight); }, [settings?.bodyweight]);
  if (!settings || !sessions || !routines || active === undefined) return null;

  const next = nextSplitIndex(settings.split, sessions);
  const nextId = next === null ? null : settings.split[next]!;
  const available = routines.filter((r) => !r.archived);
  const routine = available.find((r) => r.id === (chosen ?? nextId)) ?? available.find((r) => r.id === nextId) ?? null;
  const last = completedSessions(sessions).at(-1);
  const bwOk = bw !== null && bw >= 20 && bw <= 400;

  return (
    <Screen title="Today" className="today" footer={active ? (
      <button className="btn primary big" onClick={() => go('/workout')}>Resume {active.routineName}</button>
    ) : routine ? (
      <button className="btn primary big" disabled={!bwOk || !routine.items.length} onClick={async () => { await startWorkout(routine.id, bw!); go('/workout'); }}>Start {routine.name}</button>
    ) : undefined}>
      <UpdateNotice />
      {!isStandalone() && !isSample && <p className="notice">You’re in a browser tab. Log in the installed app so your data stays in one place. <a href="#/settings/install">How to install</a></p>}
      {!active && backupReminderDue(settings, sessions, Date.now()) && (
        <div className="notice"><p>{settings.lastBackupAt ? 'Your last backup is over a week old' : 'You haven’t made a backup yet'}, and this phone has the only copy of your workouts.</p>
          <div className="row-between"><a className="btn small" href="#/settings/backup">Back up</a><button className="btn small quiet" onClick={() => patchSettings({ backupReminderDismissedAt: Date.now() })}>Dismiss</button></div></div>
      )}

      {active ? (
        <section className="hero">
          <p className="muted">{active.source === 'past' ? `Logging ${formatDate(active.date)}` : 'In progress'}</p>
          <h2>{active.routineName}</h2>
          <p>{active.exercises.filter((e) => exerciseStatus(e) === 'done').length} of {active.exercises.length} exercises done</p>
        </section>
      ) : routine ? (
        <section className="hero">
          <p className="muted">{routine.id === nextId ? 'Next in your split' : 'Chosen for today'}</p>
          <h2>{routine.name}</h2>
          <p>{plural(routine.items.length, 'exercise')}, {plural(routine.items.reduce((a, i) => a + i.sets, 0), 'set')}</p>
          {!routine.items.length && <p className="notice">This routine has no exercises yet. <a href={`#/settings/routine/${routine.id}`}>Add some</a></p>}
          <div className="today-controls">
            <button className="btn" onClick={() => setPicking(true)}>Choose another</button>
            <div className="bw"><label htmlFor="bw-today">Bodyweight</label><NumberInput id="bw-today" decimal label="Bodyweight" unit="kg" value={bw} onChange={(v) => { setBw(v); if (v !== null && v >= 20 && v <= 400) void patchSettings({ bodyweight: v }); }} /></div>
          </div>
        </section>
      ) : <p className="empty">You have no routines. <a href="#/settings/routines">Create one in Settings</a>.</p>}

      <section className="rule">
        <h3>Last session</h3>
        {last ? (
          <a className="row" href={`#/history/${last.id}`}><MarkerIcon marker={last.marker} size={40} />
            <span className="grow">{last.routineName}<small>{formatDate(last.date)}, {ago(last.date)}</small>
              <small>{plural(last.exercises.length, 'exercise')}, {plural(last.exercises.reduce((a, e) => a + e.sets.length, 0), 'set')}{last.startedAt && last.endedAt ? `, ${formatDuration(last.endedAt - last.startedAt)}` : last.source === 'baseline' ? ', baseline' : ''}</small></span></a>
        ) : <p className="empty">Nothing logged yet. Your first workout will show up here.</p>}
      </section>

      {picking && <Sheet title="Choose a routine" onClose={() => setPicking(false)}>
        {available.map((r) => <button key={r.id} className="row" aria-pressed={r.id === routine?.id} onClick={() => { setChosen(r.id); setPicking(false); }}>
          <MarkerIcon marker={r.marker} /><span className="grow">{r.name}<small>{plural(r.items.length, 'exercise')}{r.id === nextId ? ', next in your split' : ''}</small></span></button>)}
      </Sheet>}
    </Screen>
  );
};
