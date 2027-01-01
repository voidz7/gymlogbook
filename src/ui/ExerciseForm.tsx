import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { exerciseHasHistory, newId } from '../db/actions.ts';
import { db } from '../db/db.ts';
import { MUSCLES, type Exercise, type MuscleId } from '../types.ts';
import { IconButton, Segmented, Sheet } from './components.tsx';

export const blankExercise = (name = ''): Exercise => ({ id: newId(), name, primary: 'chest', secondary: [], loadType: 'external', unilateral: false, setupNote: '', archived: false });

export const ExerciseForm = ({ initial, isNew, onSaved }: { initial: Exercise; isNew: boolean; onSaved: (e: Exercise) => void }) => {
  const [e, setE] = useState(initial);
  const [primaryChosen, setPrimaryChosen] = useState(!isNew);
  const hasHistory = useLiveQuery(() => exerciseHasHistory(initial.id), [initial.id]);
  const set = (p: Partial<Exercise>) => setE({ ...e, ...p });
  const typeChanged = hasHistory && (e.loadType !== initial.loadType || e.unilateral !== initial.unilateral);
  const valid = e.name.trim() && primaryChosen;
  return (
    <form className="stack" onSubmit={async (ev) => {
      ev.preventDefault();
      if (!valid) return;
      const saved = { ...e, name: e.name.trim(), secondary: e.secondary.filter((m) => m !== e.primary) };
      await db.exercises.put(saved);
      onSaved(saved);
    }}>
      <label className="field">Name<input value={e.name} onChange={(x) => set({ name: x.target.value })} maxLength={80} autoComplete="off" /></label>
      <label className="field">Primary muscle
        <select value={primaryChosen ? e.primary : ''} onChange={(x) => { setPrimaryChosen(true); set({ primary: x.target.value as MuscleId }); }}>
          {!primaryChosen && <option value="" disabled>Choose…</option>}
          {MUSCLES.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
        </select>
      </label>
      <fieldset className="field"><legend>Secondary muscles</legend>
        <div className="chips">{MUSCLES.filter(([id]) => !primaryChosen || id !== e.primary).map(([id, n]) => (
          <button key={id} type="button" className="chip" aria-pressed={e.secondary.includes(id)} onClick={() => set({ secondary: e.secondary.includes(id) ? e.secondary.filter((m) => m !== id) : [...e.secondary, id] })}>{n}</button>
        ))}</div>
      </fieldset>
      <div className="field"><span>Load</span>
        <Segmented label="Load" value={e.loadType} onChange={(loadType) => set({ loadType })} options={[['external', 'External weight'], ['bodyweight', 'Bodyweight + added']]} /></div>
      <div className="field"><span>Sides</span>
        <Segmented label="Sides" value={e.unilateral ? 'yes' : 'no'} onChange={(v) => set({ unilateral: v === 'yes' })} options={[['no', 'Both together'], ['yes', 'Left and right']]} /></div>
      {typeChanged && <p className="notice">You already have history for this exercise. Past sets keep their original meaning, but old and new results may not be comparable on the same chart. Creating a new exercise is usually cleaner.</p>}
      <label className="field">Setup note<textarea rows={2} value={e.setupNote} onChange={(x) => set({ setupNote: x.target.value })} placeholder="Seat height, pin, grip…" /></label>
      <button className="btn primary" disabled={!valid}>{isNew ? 'Create exercise' : 'Save changes'}</button>
    </form>
  );
};

/** Search for an exercise, or create one on the spot. */
export const ExercisePicker = ({ title, exclude = [], onPick, onClose }: { title: string; exclude?: string[]; onPick: (e: Exercise) => void; onClose: () => void }) => {
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState<Exercise | null>(null);
  const all = useLiveQuery(async () => (await db.exercises.toArray()).sort((a, b) => a.name.localeCompare(b.name))) ?? [];
  const muscle = (id: string) => MUSCLES.find(([m]) => m === id)![1];
  const list = all.filter((e) => !e.archived && !exclude.includes(e.id) && `${e.name} ${muscle(e.primary)}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Sheet full title={creating ? 'New exercise' : title} onClose={creating ? () => setCreating(null) : onClose}>
      {creating ? <ExerciseForm initial={creating} isNew onSaved={onPick} /> : <>
        <div className="search"><input type="search" placeholder="Search name or muscle" aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
          <IconButton icon="plus" label="New exercise" onClick={() => setCreating(blankExercise(q.trim()))} /></div>
        {list.map((e) => <button key={e.id} type="button" className="row" onClick={() => onPick(e)}><span className="grow">{e.name}<small>{muscle(e.primary)}</small></span></button>)}
        {!list.length && <p className="empty">No match. Tap + to create “{q.trim() || 'a new exercise'}”.</p>}
      </>}
    </Sheet>
  );
};
