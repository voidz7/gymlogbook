import type { Exercise, Session, SessionExercise, SetEntry } from '../../src/types.ts';
export const set = (weight: number | null, reps: number | null, rir: number | null = null): SetEntry => ({ id: Math.random().toString(), weight, reps, rir });
export const uni = (weight: number | null, l: [number | null, number | null], r: [number | null, number | null]): SetEntry =>
  ({ id: Math.random().toString(), weight, left: { reps: l[0], rir: l[1] }, right: { reps: r[0], rir: r[1] } });
export const exercise = (id: string, p: Partial<Exercise> = {}): Exercise =>
  ({ id, name: id, primary: 'chest', secondary: [], loadType: 'external', unilateral: false, setupNote: '', archived: false, ...p });
export const entry = (ex: Exercise, sets: SetEntry[]): SessionExercise => {
  const { archived: _, id, ...rest } = ex;
  return { ...rest, id: Math.random().toString(), exerciseId: id, plannedSets: sets.length, skipped: false, firstLoggedAt: null, sets };
};
let n = 0;
export const session = (date: string, exercises: SessionExercise[], p: Partial<Session> = {}): Session => ({
  id: `s${++n}`, status: 'completed', source: 'live', routineId: 'U', routineName: 'Upper', marker: { letter: 'U', shape: 'circle' }, splitIndex: null,
  date, startedAt: null, endedAt: null, bodyweight: 80, currentIndex: 0, onScreen: false, exercises, createdAt: n, updatedAt: n, ...p,
});
