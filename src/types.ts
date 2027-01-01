export const MUSCLES = [
  ['chest', 'Chest'], ['front-delts', 'Front delts'], ['side-delts', 'Side delts'], ['rear-delts', 'Rear delts'],
  ['lats', 'Lats'], ['upper-back', 'Upper back'], ['traps', 'Traps'], ['lower-back', 'Lower back'],
  ['biceps', 'Biceps'], ['triceps', 'Triceps'], ['forearms', 'Forearms'],
  ['abs', 'Abs'], ['obliques', 'Obliques'], ['neck', 'Neck'],
  ['quads', 'Quads'], ['hamstrings', 'Hamstrings'], ['glutes', 'Glutes'], ['adductors', 'Adductors'],
  ['abductors', 'Abductors'], ['calves', 'Calves'], ['tibialis', 'Tibialis'], ['hip-flexors', 'Hip flexors'],
] as const;
export type MuscleId = (typeof MUSCLES)[number][0];
export const muscleName = (id: string): string => MUSCLES.find(([m]) => m === id)?.[1] ?? id;
export const isMuscle = (id: unknown): id is MuscleId => MUSCLES.some(([m]) => m === id);

export type LoadType = 'external' | 'bodyweight';

export interface Exercise {
  id: string;
  name: string;
  primary: MuscleId;
  secondary: MuscleId[];
  loadType: LoadType;
  unilateral: boolean;
  setupNote: string;
  archived: boolean;
}

export interface RoutineItem { id: string; exerciseId: string; sets: number }

export type MarkerShape = 'circle' | 'square' | 'diamond' | 'hexagon';
/** How the routine appears in the calendar: a letter inside a shape, so color is never the only cue. */
export interface Marker { letter: string; shape: MarkerShape }

export interface Routine {
  id: string;
  name: string;
  marker: Marker;
  items: RoutineItem[];
  archived: boolean;
}

/** null always means "not entered". It never means zero. RIR 4 means "4 or more". */
export interface Effort { reps: number | null; rir: number | null }
export interface BilateralSet extends Effort { id: string; weight: number | null }
export interface UnilateralSet { id: string; weight: number | null; left: Effort; right: Effort }
export type SetEntry = BilateralSet | UnilateralSet;
export const isUnilateralSet = (s: SetEntry): s is UnilateralSet => 'left' in s;

/** A snapshot of the exercise as it was when performed. Later edits to the exercise never reach it. */
export interface SessionExercise {
  id: string;
  exerciseId: string;
  name: string;
  primary: MuscleId;
  secondary: MuscleId[];
  loadType: LoadType;
  unilateral: boolean;
  setupNote: string;
  plannedSets: number;
  skipped: boolean;
  /** When the first set was filled in. Used to store the order exercises were really done. */
  firstLoggedAt: number | null;
  sets: SetEntry[];
}

export interface Session {
  id: string;
  status: 'active' | 'completed';
  source: 'live' | 'past' | 'baseline';
  routineId: string | null;
  routineName: string;
  marker: Marker;
  /** Position in the split when this was started, or null for a routine outside the split. */
  splitIndex: number | null;
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  startedAt: number | null;
  endedAt: number | null;
  bodyweight: number;
  currentIndex: number;
  /** True while the workout screen is showing, so a killed app reopens on it. */
  onScreen: boolean;
  exercises: SessionExercise[];
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  id: 'main';
  split: string[];
  bodyweight: number | null;
  setupComplete: boolean;
  setupAt: number | null;
  lastBackupAt: number | null;
  backupReminderDismissedAt: number | null;
  browserAcknowledged: boolean;
}
