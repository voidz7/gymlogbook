import { isValidDate } from '../calc/dates.ts';
import { compareSessions } from '../calc/split.ts';
import { isRirMissing, isSetComplete, scoreSet } from '../calc/strength.ts';
import { isMuscle, isUnilateralSet, type Exercise, type Routine, type Session, type Settings } from '../types.ts';
import { db as liveDb, type LogbookDB } from './db.ts';

export const BACKUP_VERSION = 1;
export interface BackupData { exercises: Exercise[]; routines: Routine[]; sessions: Session[]; settings: Settings }
export interface Backup { app: 'gymlogbook'; version: number; exportedAt: string; data: BackupData }

export const createBackup = async (database: LogbookDB = liveDb): Promise<Backup> =>
  database.transaction('r', database.exercises, database.routines, database.sessions, database.settings, async () => ({
    app: 'gymlogbook' as const, version: BACKUP_VERSION, exportedAt: new Date().toISOString(),
    data: {
      exercises: await database.exercises.toArray(), routines: await database.routines.toArray(),
      sessions: await database.sessions.toArray(), settings: (await database.settings.get('main'))!,
    },
  }));

/* ---------- Validation: everything is checked before anything is replaced ---------- */

export class BackupError extends Error {}
type Obj = Record<string, unknown>;
const fail = (where: string, problem: string): never => { throw new BackupError(`${where}: ${problem}.`); };
const obj = (v: unknown, w: string): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : fail(w, 'is missing or damaged'));
const arr = (v: unknown, w: string): unknown[] => (Array.isArray(v) ? v : fail(w, 'should be a list'));
const str = (v: unknown, w: string): string => (typeof v === 'string' ? v : fail(w, 'should be text'));
const id = (v: unknown, w: string): string => (str(v, w) ? (v as string) : fail(w, 'is empty'));
const bool = (v: unknown, w: string) => { if (typeof v !== 'boolean') fail(w, 'should be true or false'); };
const num = (v: unknown, w: string, min = 0, max = Number.MAX_SAFE_INTEGER) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) fail(w, 'has an invalid number');
};
const int = (v: unknown, w: string, min = 0, max?: number) => { num(v, w, min, max); if (!Number.isInteger(v)) fail(w, 'should be a whole number'); };
const maybe = (v: unknown, check: (v: unknown) => void) => { if (v !== null) check(v); };
const oneOf = (v: unknown, options: string[], w: string) => { if (!options.includes(v as string)) fail(w, 'has an unknown value'); };
const unique = (ids: string[], w: string) => { if (new Set(ids).size !== ids.length) fail(w, 'contains duplicates'); };

const checkTags = (e: Obj, w: string) => {
  str(e.name, `${w} name`);
  if (!isMuscle(e.primary)) fail(w, 'has an unknown primary muscle');
  if (!arr(e.secondary, `${w} secondary muscles`).every(isMuscle)) fail(w, 'has an unknown secondary muscle');
  oneOf(e.loadType, ['external', 'bodyweight'], `${w} load type`);
  bool(e.unilateral, `${w} unilateral`);
  str(e.setupNote, `${w} setup note`);
};
const checkMarker = (v: unknown, w: string) => {
  const m = obj(v, `${w} marker`);
  str(m.letter, `${w} marker`); oneOf(m.shape, ['circle', 'square', 'diamond', 'hexagon'], `${w} marker`);
};
const checkEffort = (v: unknown, w: string) => {
  const e = obj(v, w);
  maybe(e.reps, (x) => int(x, `${w} reps`)); maybe(e.rir, (x) => int(x, `${w} RIR`, 0, 4));
};

const validateData = (raw: unknown): BackupData => {
  const d = obj(raw, 'Backup data');
  const exIds = arr(d.exercises, 'Exercises').map((v, i) => {
    const w = `Exercise ${i + 1}`; const e = obj(v, w);
    checkTags(e, w); bool(e.archived, `${w} archived`);
    return id(e.id, `${w} ID`);
  });
  unique(exIds, 'Exercises');
  const exercises = new Set(exIds);
  const routineIds = arr(d.routines, 'Routines').map((v, i) => {
    const w = `Routine ${i + 1}`; const r = obj(v, w);
    str(r.name, `${w} name`); checkMarker(r.marker, w); bool(r.archived, `${w} archived`);
    for (const it of arr(r.items, `${w} exercises`)) {
      const item = obj(it, `${w} exercise`);
      id(item.id, `${w} exercise ID`); int(item.sets, `${w} sets`, 1, 20);
      if (!exercises.has(item.exerciseId as string)) fail(w, 'refers to an exercise that is not in the file');
    }
    return id(r.id, `${w} ID`);
  });
  unique(routineIds, 'Routines');
  const sessions = arr(d.sessions, 'Sessions').map((v, i) => {
    const s = obj(v, `Session ${i + 1}`);
    if (!isValidDate(s.date)) fail(`Session ${i + 1}`, 'has an invalid date');
    const w = `Session on ${s.date}`;
    oneOf(s.status, ['active', 'completed'], `${w} status`); oneOf(s.source, ['live', 'past', 'baseline'], `${w} source`);
    maybe(s.routineId, (x) => str(x, `${w} routine`)); str(s.routineName, `${w} routine name`); checkMarker(s.marker, w);
    maybe(s.splitIndex, (x) => int(x, `${w} split position`)); maybe(s.startedAt, (x) => num(x, `${w} start`)); maybe(s.endedAt, (x) => num(x, `${w} end`));
    num(s.bodyweight, `${w} bodyweight`, 1, 1000); int(s.currentIndex, `${w} position`); bool(s.onScreen, w); num(s.createdAt, w); num(s.updatedAt, w);
    for (const x of arr(s.exercises, `${w} exercises`)) {
      const e = obj(x, `${w} exercise`); const ew = `${w}, ${String(e.name)}`;
      id(e.id, `${ew} ID`); id(e.exerciseId, `${ew} exercise ID`); checkTags(e, ew); int(e.plannedSets, `${ew} planned sets`); bool(e.skipped, ew);
      if (!exercises.has(e.exerciseId as string)) fail(ew, 'is not in the exercise list');
      maybe(e.firstLoggedAt, (t) => num(t, ew));
      for (const y of arr(e.sets, `${ew} sets`)) {
        const set = obj(y, `${ew} set`);
        id(set.id, `${ew} set ID`); maybe(set.weight, (x2) => num(x2, `${ew} weight`, 0, 10_000));
        if (e.unilateral) { checkEffort(set.left, `${ew} left`); checkEffort(set.right, `${ew} right`); }
        else { if ('left' in set) fail(ew, 'mixes one-sided and two-sided sets'); checkEffort(set, ew); }
      }
    }
    id(s.id, `${w} ID`);
    return s as unknown as Session;
  });
  unique(sessions.map((s) => s.id), 'Sessions');
  if (sessions.filter((s) => s.status === 'active').length > 1) fail('Sessions', 'has more than one workout in progress');
  const st = obj(d.settings, 'Settings');
  if (st.id !== 'main') fail('Settings', 'is damaged');
  if (!arr(st.split, 'Split').every((r) => routineIds.includes(r as string))) fail('Split', 'refers to a routine that is not in the file');
  maybe(st.bodyweight, (x) => num(x, 'Bodyweight', 1, 1000)); bool(st.setupComplete, 'Settings'); bool(st.browserAcknowledged, 'Settings');
  for (const k of ['setupAt', 'lastBackupAt', 'backupReminderDismissedAt']) maybe(st[k], (x) => num(x, 'Settings'));
  return d as unknown as BackupData;
};

/** One step per old version, applied in order. Add `1: (data) => ...` when BACKUP_VERSION becomes 2. */
const migrations: Record<number, (data: unknown) => unknown> = {};

export const parseBackup = (text: string): Backup => {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new BackupError('This file is not a readable backup. It may be incomplete or the wrong file.'); }
  if (!raw || typeof raw !== 'object' || (raw as Obj).app !== 'gymlogbook') throw new BackupError('This is not a Gym Logbook backup file.');
  const b = raw as Obj;
  int(b.version, 'Backup version', 1);
  if ((b.version as number) > BACKUP_VERSION) throw new BackupError('This backup was made by a newer version of the app. Update the app, then try again.');
  if (typeof b.exportedAt !== 'string' || Number.isNaN(Date.parse(b.exportedAt))) fail('Backup date', 'is invalid');
  let data = b.data;
  for (let v = b.version as number; v < BACKUP_VERSION; v++) data = migrations[v]!(data);
  return { app: 'gymlogbook', version: BACKUP_VERSION, exportedAt: b.exportedAt as string, data: validateData(data) };
};

export interface BackupSummary { exportedAt: string; sessions: number; sets: number; exercises: number; routines: string[]; from: string | null; to: string | null; inProgress: boolean }
export const summarize = (b: Backup): BackupSummary => {
  const done = b.data.sessions.filter((s) => s.status === 'completed').sort(compareSessions);
  return {
    exportedAt: b.exportedAt, sessions: done.length, sets: done.reduce((a, s) => a + s.exercises.reduce((x, e) => x + e.sets.length, 0), 0),
    exercises: b.data.exercises.length, routines: b.data.routines.filter((r) => !r.archived).map((r) => r.name),
    from: done[0]?.date ?? null, to: done.at(-1)?.date ?? null, inProgress: b.data.sessions.some((s) => s.status === 'active'),
  };
};

/** All or nothing: any failure rolls the whole transaction back. */
export const restoreBackup = async (b: Backup, database: LogbookDB = liveDb): Promise<void> =>
  database.transaction('rw', database.exercises, database.routines, database.sessions, database.settings, async () => {
    if (await database.sessions.where('status').equals('active').count()) throw new BackupError('Finish or discard your current workout before restoring.');
    const current = await database.settings.get('main');
    await Promise.all([database.exercises.clear(), database.routines.clear(), database.sessions.clear(), database.settings.clear()]);
    await database.exercises.bulkAdd(b.data.exercises);
    await database.routines.bulkAdd(b.data.routines);
    await database.sessions.bulkAdd(b.data.sessions);
    // The file now matches the phone, so it counts as the latest backup.
    await database.settings.add({ ...b.data.settings, browserAcknowledged: current?.browserAcknowledged ?? false, lastBackupAt: Date.parse(b.exportedAt), backupReminderDismissedAt: null });
  });

const WEEK = 7 * 86_400_000;
export const backupReminderDue = (settings: Settings, sessions: Session[], now: number): boolean => {
  const since = settings.lastBackupAt ?? settings.setupAt ?? now;
  return now - since > WEEK
    && now - (settings.backupReminderDismissedAt ?? 0) > WEEK
    && sessions.some((s) => s.status === 'completed' && s.source !== 'baseline' && s.updatedAt > (settings.lastBackupAt ?? 0));
};

/* ---------- CSV ---------- */

const cell = (v: string | number | null): string => {
  const s = v === null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const rir = (v: number | null) => (v === 4 ? '4+' : v);
const CSV_HEADER = ['date', 'routine', 'session_type', 'exercise', 'load_type', 'set', 'weight_kg', 'bodyweight_kg', 'reps', 'rir', 'left_reps', 'left_rir', 'right_reps', 'right_rir', 'estimated_strength_kg', 'rir_logged', 'session_id', 'exercise_id'];
export const createCsv = (sessions: Session[]): string => {
  const rows = sessions.filter((s) => s.status === 'completed').sort(compareSessions).flatMap((s) => s.exercises.flatMap((e) =>
    e.sets.filter((set) => isSetComplete(set, e)).map((set, i) => {
      const effort = isUnilateralSet(set)
        ? [null, null, set.left.reps, rir(set.left.rir), set.right.reps, rir(set.right.rir)]
        : [set.reps, rir(set.rir), null, null, null, null];
      return [s.date, s.routineName, s.source, e.name, e.loadType, i + 1, set.weight, s.bodyweight, ...effort,
        Math.round(scoreSet(set, e, s.bodyweight)!.score * 100) / 100, isRirMissing(set) ? 'no' : 'yes', s.id, e.exerciseId];
    })));
  return [CSV_HEADER, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
};
