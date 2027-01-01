import { today } from '../calc/dates.ts';
import { nextSplitIndex, splitIndexFor } from '../calc/split.ts';
import { isSetComplete, isSetTouched } from '../calc/strength.ts';
import type { Exercise, Routine, Session, SessionExercise, SetEntry, Settings } from '../types.ts';
import { db } from './db.ts';
import { LOWER_ID, SEED_ROWS, UPPER_ID } from './seed.ts';

/** crypto.randomUUID needs https, so fall back for testing over the local network. */
export const newId = (): string =>
  crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export const emptySet = (unilateral: boolean): SetEntry => unilateral
  ? { id: newId(), weight: null, left: { reps: null, rir: null }, right: { reps: null, rir: null } }
  : { id: newId(), weight: null, reps: null, rir: null };

export const snapshotExercise = (ex: Exercise, sets: number): SessionExercise => ({
  id: newId(), exerciseId: ex.id, name: ex.name, primary: ex.primary, secondary: [...ex.secondary], loadType: ex.loadType,
  unilateral: ex.unilateral, setupNote: ex.setupNote, plannedSets: sets, skipped: false, firstLoggedAt: null,
  sets: Array.from({ length: sets }, () => emptySet(ex.unilateral)),
});

export const patchSettings = (patch: Partial<Settings>) => db.settings.update('main', patch);

/* ---------- Sessions ---------- */

export const activeSession = () => db.sessions.where('status').equals('active').first();

/** Every edit goes through here: read, change, write, in one transaction, straight away. */
export const updateSession = (id: string, change: (s: Session) => void): Promise<void> =>
  db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(id);
    if (!s) return;
    change(s);
    s.updatedAt = Date.now();
    await db.sessions.put(s);
  });

export const startWorkout = (routineId: string, bodyweight: number, past?: { date: string }): Promise<Session> =>
  db.transaction('rw', db.sessions, db.routines, db.exercises, db.settings, async () => {
    const existing = await activeSession();
    if (existing) return existing;
    const [routine, settings, sessions] = await Promise.all([db.routines.get(routineId), db.settings.get('main'), db.sessions.toArray()]);
    if (!routine || !settings) throw new Error('Routine not found');
    const found = await db.exercises.bulkGet(routine.items.map((i) => i.exerciseId));
    const now = Date.now();
    const date = past?.date ?? today();
    const before = past ? sessions.filter((s) => s.date <= date) : sessions;
    const session: Session = {
      id: newId(), status: 'active', source: past ? 'past' : 'live', routineId, routineName: routine.name, marker: { ...routine.marker },
      splitIndex: splitIndexFor(settings.split, routineId, nextSplitIndex(settings.split, before)),
      date, startedAt: past ? null : now, endedAt: null, bodyweight, currentIndex: 0, onScreen: true,
      exercises: routine.items.flatMap((item, i) => { const ex = found[i]; return ex && !ex.archived ? [snapshotExercise(ex, item.sets)] : []; }),
      createdAt: now, updatedAt: now,
    };
    await db.sessions.add(session);
    return session;
  });

/** Keeps only completed sets, and stores exercises in the order they were really done. */
export const pruneSession = (s: Session): void => {
  s.exercises = s.exercises
    .map((e) => ({ ...e, skipped: false, sets: e.sets.filter((set) => isSetComplete(set, e)) }))
    .filter((e) => e.sets.length > 0);
};

export const finishWorkout = (id: string) => updateSession(id, (s) => {
  pruneSession(s);
  if (s.source === 'live') s.exercises.sort((a, b) => (a.firstLoggedAt ?? Infinity) - (b.firstLoggedAt ?? Infinity));
  s.status = 'completed';
  s.endedAt = s.source === 'live' ? Date.now() : null;
  s.currentIndex = 0;
  s.onScreen = false;
});

export const replaceSession = (s: Session) => db.sessions.put({ ...s, updatedAt: Date.now() });
export const deleteSession = (id: string) => db.sessions.delete(id);

/** Swapping never discards logged sets: if there are any, they stay and the new exercise goes next. */
export const swapExercise = (sessionId: string, index: number, next: Exercise) => updateSession(sessionId, (s) => {
  const old = s.exercises[index];
  if (!old) return;
  const entry = snapshotExercise(next, Math.max(old.plannedSets, 1));
  if (old.sets.some(isSetTouched)) {
    old.sets = old.sets.filter(isSetTouched);
    s.exercises.splice(index + 1, 0, entry);
    s.currentIndex = index + 1;
  } else s.exercises[index] = entry;
});

export const addExerciseToday = (sessionId: string, ex: Exercise) => updateSession(sessionId, (s) => {
  const at = Math.min(s.currentIndex + 1, s.exercises.length);
  s.exercises.splice(at, 0, snapshotExercise(ex, 1));
  s.currentIndex = at;
});

/** The setup note is permanent, so it updates the exercise as well as today's copy. */
export const saveSetupNote = async (sessionId: string, exerciseId: string, note: string) => {
  await db.exercises.update(exerciseId, { setupNote: note });
  await updateSession(sessionId, (s) => { for (const e of s.exercises) if (e.exerciseId === exerciseId) e.setupNote = note; });
};

export const setRoutineDefault = (routineId: string, exerciseId: string, sets: number) =>
  db.transaction('rw', db.routines, async () => {
    const r = await db.routines.get(routineId);
    if (!r) return;
    for (const i of r.items) if (i.exerciseId === exerciseId) i.sets = sets;
    await db.routines.put(r);
  });

/* ---------- First launch ---------- */

export const completeSetup = (bodyweight: number, baselines: { upper: string | null; lower: string | null }) =>
  db.transaction('rw', db.sessions, db.routines, db.exercises, db.settings, async () => {
    const now = Date.now();
    for (const [routineId, date, splitIndex] of [[UPPER_ID, baselines.upper, 0], [LOWER_ID, baselines.lower, 1]] as const) {
      if (!date) continue;
      const routine = (await db.routines.get(routineId))!;
      const exercises: SessionExercise[] = [];
      for (const item of routine.items) {
        const ex = (await db.exercises.get(item.exerciseId))!;
        const seed = SEED_ROWS.find((r) => r.id === ex.id)!;
        exercises.push({
          ...snapshotExercise(ex, 0), plannedSets: seed.results.length,
          sets: seed.results.map((r): SetEntry => Array.isArray(r)
            ? { id: newId(), weight: seed.weight, left: { reps: r[0], rir: null }, right: { reps: r[1], rir: null } }
            : { id: newId(), weight: seed.weight, reps: r, rir: null }),
        });
      }
      await db.sessions.put({
        id: `baseline-${routineId}`, status: 'completed', source: 'baseline', routineId, routineName: routine.name, marker: { ...routine.marker },
        splitIndex, date, startedAt: null, endedAt: null, bodyweight, currentIndex: 0, onScreen: false, exercises, createdAt: now + splitIndex, updatedAt: now,
      });
    }
    await patchSettings({ bodyweight, setupComplete: true, setupAt: now });
  });

/* ---------- Library ---------- */

export const exerciseHasHistory = async (id: string): Promise<boolean> =>
  (await db.sessions.filter((s) => s.exercises.some((e) => e.exerciseId === id)).count()) > 0;

/** Only for exercises never performed. Anything with history can be archived instead. */
export const deleteUnusedExercise = (id: string) => db.transaction('rw', db.exercises, db.routines, db.sessions, async () => {
  if (await exerciseHasHistory(id)) throw new Error('This exercise has history. Archive it instead.');
  await db.routines.toCollection().modify((r: Routine) => { r.items = r.items.filter((i) => i.exerciseId !== id); });
  await db.exercises.delete(id);
});

export const archiveRoutine = (id: string) => db.transaction('rw', db.routines, db.settings, async () => {
  await db.routines.update(id, { archived: true });
  const s = (await db.settings.get('main'))!;
  await patchSettings({ split: s.split.filter((r) => r !== id) });
});
