import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import * as A from '../../src/db/actions.ts';
import { backupReminderDue, createBackup, createCsv, parseBackup, restoreBackup, summarize } from '../../src/db/backup.ts';
import { db, LogbookDB } from '../../src/db/db.ts';
import { UPPER_ID } from '../../src/db/seed.ts';

beforeEach(async () => { await db.delete(); await db.open(); });
const setup = () => A.completeSetup(80, { upper: '2026-01-01', lower: '2026-01-02' });
const logFirst = async () => {
  const s = await A.startWorkout(UPPER_ID, 81);
  await A.updateSession(s.id, (x) => { x.exercises[0]!.sets[0] = { id: 'a', weight: 36, reps: 8, rir: 1 }; });
  await A.finishWorkout(s.id);
  return s.id;
};

describe('database', () => {
  it('seeds the routines and baselines', async () => {
    await setup();
    expect(await db.exercises.count()).toBe(24);
    expect((await db.routines.get(UPPER_ID))!.items.map((i) => i.sets)).toEqual([1, 1, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1]);
    const u = (await db.sessions.get('baseline-rt-upper'))!;
    expect(u.exercises[1]!.sets[0]).toMatchObject({ weight: 13.75, left: { reps: 8, rir: null }, right: { reps: 7, rir: null } });
    expect(u.exercises[3]).toMatchObject({ loadType: 'bodyweight', sets: [{ weight: null, reps: 7 }] });
  });
  it('keeps one active workout and only completed sets', async () => {
    await setup();
    const a = await A.startWorkout(UPPER_ID, 80), b = await A.startWorkout('rt-lower', 80);
    expect(b.id).toBe(a.id);
    await A.updateSession(a.id, (s) => {
      s.exercises[4]!.sets[0] = { id: 'x', weight: 25, reps: 6, rir: null }; s.exercises[4]!.firstLoggedAt = 1;
      s.exercises[0]!.sets[0] = { id: 'y', weight: 35, reps: 9, rir: 0 }; s.exercises[0]!.firstLoggedAt = 2;
    });
    await A.finishWorkout(a.id);
    expect((await db.sessions.get(a.id))!.exercises.map((e) => e.name)).toEqual(['Chest Fly', 'Preacher Curl']);
  });
  it('rename, routine removal, type change and archive leave history untouched', async () => {
    await setup(); const id = await logFirst(); const before = await db.sessions.toArray();
    await db.exercises.update('ex-preacher-curl', { name: 'Curl', unilateral: true, primary: 'forearms', archived: true });
    await db.routines.update(UPPER_ID, { name: 'Torso', items: [] });
    await A.archiveRoutine(UPPER_ID);
    expect(await db.sessions.toArray()).toEqual(before);
    expect((await db.sessions.get(id))!.exercises[0]!.name).toBe('Preacher Curl');
    await expect(A.deleteUnusedExercise('ex-preacher-curl')).rejects.toThrow('history');
  });
  it('swapping keeps sets already logged', async () => {
    const s = await A.startWorkout(UPPER_ID, 80), sldl = (await db.exercises.get('ex-sldl'))!;
    await A.updateSession(s.id, (x) => { x.exercises[0]!.sets[0]!.weight = 30; });
    await A.swapExercise(s.id, 0, sldl); await A.swapExercise(s.id, 3, sldl);
    expect((await db.sessions.get(s.id))!.exercises.slice(0, 5).map((e) => e.name)).toEqual(['Preacher Curl', 'SLDL', 'Tricep Extension', 'SLDL', 'Pull Up']);
  });
  it('a later schema version upgrades in place without losing sessions', async () => {
    await setup(); await logFirst(); const before = await db.sessions.toArray(); db.close();
    class V2 extends LogbookDB { constructor() { super(); this.version(2).stores({ runs: 'id' }).upgrade((tx) => tx.table('exercises').toCollection().modify({ extra: 1 })); } }
    const v2 = new V2(); await v2.open();
    expect(await v2.sessions.toArray()).toEqual(before);
    expect((await v2.exercises.toArray()).every((e) => (e as unknown as { extra: number }).extra === 1)).toBe(true);
    v2.close();
  });
});

describe('backup', () => {
  it('round trips exactly', async () => {
    await setup(); await logFirst();
    const b = await createBackup(), text = JSON.stringify(b);
    await db.sessions.clear(); await db.exercises.update('ex-sldl', { name: 'x' });
    await restoreBackup(parseBackup(text));
    const again = await createBackup();
    expect(again.data.sessions).toEqual(b.data.sessions); expect(again.data.exercises).toEqual(b.data.exercises); expect(again.data.routines).toEqual(b.data.routines);
    expect(summarize(b)).toMatchObject({ sessions: 3, sets: 30, exercises: 24, from: '2026-01-01' });
  });
  it('rejects bad files', async () => {
    await setup(); const good = JSON.stringify(await createBackup());
    const bad = (f: (b: any) => void) => { const b = JSON.parse(good); f(b); return JSON.stringify(b); };
    for (const t of ['', 'hello', '[]', 'null', '{}', good.slice(0, 500), bad((b) => { b.version = 99; }), bad((b) => { delete b.data.sessions; }),
      bad((b) => { b.data.sessions[0].date = '2026-13-01'; }), bad((b) => { b.data.sessions[0].exercises[0].sets[0].reps = 'x'; }),
      bad((b) => { b.data.sessions[1].exercises[1].sets[0] = { id: 'q', weight: 1, reps: 1, rir: 1 }; }), bad((b) => { b.data.settings.split = ['nope']; }),
      bad((b) => { b.data.exercises.pop(); }), bad((b) => { b.data.sessions.push(b.data.sessions[0]); })]) expect(() => parseBackup(t)).toThrow();
  });
  it('rolls back if writing fails, and refuses during a workout', async () => {
    await setup(); const before = await createBackup(), broken = structuredClone(before);
    broken.data.sessions.push(broken.data.sessions[0]!);
    await expect(restoreBackup(broken)).rejects.toThrow();
    expect((await createBackup()).data).toEqual(before.data);
    await A.startWorkout(UPPER_ID, 80);
    await expect(restoreBackup(before)).rejects.toThrow('current workout');
  });
  it('CSV has one row per set', async () => {
    await setup(); await db.exercises.update('ex-sldl', {}); await logFirst();
    const lines = createCsv(await db.sessions.toArray()).trim().split('\r\n');
    expect(lines).toHaveLength(31);
    expect(lines.at(-1)).toContain('Preacher Curl,external,1,36,81,8,1,,,,,46.8,yes');
  });
  it('reminds after 7 days only when there are new sessions', async () => {
    await setup(); const st = (await db.settings.get('main'))!, later = Date.now() + 8 * 86_400_000;
    expect(backupReminderDue(st, await db.sessions.toArray(), later)).toBe(false);
    await logFirst(); const ss = await db.sessions.toArray();
    expect(backupReminderDue(st, ss, later)).toBe(true);
    expect(backupReminderDue(st, ss, Date.now())).toBe(false);
    expect(backupReminderDue({ ...st, backupReminderDismissedAt: later - 1000 }, ss, later)).toBe(false);
    expect(backupReminderDue({ ...st, lastBackupAt: Date.now() + 1000 }, ss, later + 8 * 86_400_000)).toBe(false);
  });
});
