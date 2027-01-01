import type { Exercise, LoadType, MuscleId, Routine } from '../types.ts';

type Result = number | [left: number, right: number];
interface SeedRow { id: string; name: string; weight: number | null; results: Result[]; note: string; primary: MuscleId; secondary: MuscleId[]; loadType: LoadType }

const row = (id: string, name: string, weight: number | null, results: Result[], note: string, primary: MuscleId, ...secondary: MuscleId[]): SeedRow =>
  ({ id: `ex-${id}`, name, weight, results, note, primary, secondary, loadType: weight === null ? 'bodyweight' : 'external' });

export const UPPER: SeedRow[] = [
  row('preacher-curl', 'Preacher Curl', 35, [8], '', 'biceps', 'forearms'),
  row('tricep-extension', 'Tricep Extension', 13.75, [[8, 7]], 'Height 28', 'triceps'),
  row('shoulder-press', 'Shoulder Press', 11, [6], '', 'front-delts', 'triceps', 'side-delts'),
  row('pull-up', 'Pull Up', null, [7], '', 'lats', 'biceps', 'upper-back'),
  row('chest-fly', 'Chest Fly', 22.5, [6], '', 'chest', 'front-delts'),
  row('rear-delt-fly', 'Rear Delt Fly', 17.5, [6], '', 'rear-delts', 'upper-back'),
  row('kelso-shrug', 'Kelso Shrug', 40, [5, 5], '', 'upper-back'),
  row('ab-crunch', 'Ab Crunch', 10, [6, 6], '', 'abs'),
  row('recline-curl', 'Recline Curl', 20, [4], '', 'biceps', 'forearms'),
  row('incline-smith-bench', 'Incline Smith Bench', 22.5, [6], '', 'chest', 'front-delts', 'triceps'),
  row('lateral-raise', 'Lateral Raise', 6.25, [[6, 6]], 'Height 12', 'side-delts'),
  row('single-arm-overhead-extension', 'Single Arm Overhead Extension', 11.25, [[5, 5]], 'Height 20', 'triceps'),
  row('sagittal-plane-pulldown', 'Sagittal Plane Pulldown', 55, [6], '', 'lats', 'biceps'),
  row('reverse-curl', 'Reverse Curl', 20, [6], '', 'forearms', 'biceps'),
  row('wrist-curl', 'Wrist Curl', 10, [[7, 8]], 'Height 17', 'forearms'),
  row('finger-flexion', 'Finger Flexion', 25, [15], '', 'forearms'),
];
export const LOWER: SeedRow[] = [
  row('leg-extension', 'Leg Extension', 60, [5, 5], '', 'quads'),
  row('dorsiflexion', 'Dorsiflexion', 30, [5], '', 'tibialis'),
  row('calf-raise', 'Calf Raise', 140, [8, 8], '', 'calves'),
  row('hamstring-curl', 'Hamstring Curl', 70, [6, 5], '', 'hamstrings'),
  row('adductor', 'Adductor', 25, [7], 'Hole 6', 'adductors'),
  row('abductor', 'Abductor', 30, [5], '', 'abductors', 'glutes'),
  row('hip-thrust', 'Hip Thrust', 40, [6], '', 'glutes', 'hamstrings'),
  row('sldl', 'SLDL', 90, [6], '', 'hamstrings', 'glutes', 'lower-back'),
];
export const SEED_ROWS = [...UPPER, ...LOWER];
export const UPPER_ID = 'rt-upper';
export const LOWER_ID = 'rt-lower';

export const seedExercises = (): Exercise[] => SEED_ROWS.map((r) => ({
  id: r.id, name: r.name, primary: r.primary, secondary: r.secondary, loadType: r.loadType,
  unilateral: Array.isArray(r.results[0]), setupNote: r.note, archived: false,
}));

const items = (rows: SeedRow[]) => rows.map((r) => ({ id: `it-${r.id}`, exerciseId: r.id, sets: r.results.length }));
export const seedRoutines = (): Routine[] => [
  { id: UPPER_ID, name: 'Upper', marker: { letter: 'U', shape: 'circle' }, items: items(UPPER), archived: false },
  { id: LOWER_ID, name: 'Lower', marker: { letter: 'L', shape: 'square' }, items: items(LOWER), archived: false },
];
export const seedSplit = (): string[] => [UPPER_ID, LOWER_ID];
