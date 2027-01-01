/* DEVELOPMENT ONLY. About 6 months of made-up training, in its own database (see db.ts). Never in the production build. */
import { addDays, today } from '../calc/dates.ts';
import { newId } from '../db/actions.ts';
import { db } from '../db/db.ts';
import { LOWER_ID, SEED_ROWS, UPPER_ID } from '../db/seed.ts';
import type { Session, SetEntry } from '../types.ts';

/** Repeatable random numbers, so screenshots and tests don't change between runs. */
const random = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

export const loadSample = async (): Promise<void> => {
  if (new URLSearchParams(location.search).get('sample') !== 'keep') { await db.delete(); await db.open(); }
  if (await db.sessions.count()) return;
  const rnd = random(7), exercises = await db.exercises.toArray(), routines = await db.routines.toArray();
  // Gain per 4 weeks by exercise: some quick, some slow, one falling.
  const gain = new Map(SEED_ROWS.map((r, i) => [r.id, r.id === 'ex-chest-fly' ? -0.015 : 0.005 + ((i * 7) % 11) * 0.004]));
  const sessions: Session[] = [];
  const DAYS = 182;
  for (let day = 0, n = 0; day <= DAYS; day += rnd() < 0.15 ? 5 : rnd() < 0.5 ? 3 : 2, n++) {
    const routine = routines.find((r) => r.id === (n % 2 ? LOWER_ID : UPPER_ID))!, date = addDays(today(), day - DAYS);
    const start = new Date(`${date}T17:30:00`).getTime();
    sessions.push({
      id: `sample-${n}`, status: 'completed', source: n < 2 ? 'baseline' : 'live', routineId: routine.id, routineName: routine.name, marker: routine.marker, splitIndex: n % 2,
      date, startedAt: n < 2 ? null : start, endedAt: n < 2 ? null : start + (55 + rnd() * 30) * 60_000, bodyweight: Math.round((78 + day / 90 + rnd()) * 10) / 10, currentIndex: 0, onScreen: false, createdAt: start, updatedAt: start,
      exercises: routine.items.flatMap((item, k) => {
        if (n > 1 && rnd() < 0.06) return [];
        const ex = exercises.find((e) => e.id === item.exerciseId)!, seed = SEED_ROWS.find((r) => r.id === ex.id)!;
        const first = seed.results[0]!, base = Array.isArray(first) ? first[0] : first;
        const strength = (1 + base / 30) * (1 + (gain.get(ex.id)! * day) / 28) * (1 + (rnd() - 0.5) * 0.04);
        const step = seed.weight === null ? 0 : seed.weight < 15 ? 1.25 : 2.5;
        // Add weight once it is worth a full step.
        const weight = seed.weight === null ? null : Math.max(step, seed.weight + Math.floor((seed.weight * (strength / (1 + base / 30) - 1)) / step) * step);
        const load = seed.weight === null ? 1 : weight! / seed.weight;
        const logged = n > 8 && rnd() > 0.15;
        const effort = (off: number) => { const rir = logged ? Math.floor(rnd() * 4) : null; return { rir, reps: Math.max(1, Math.round((strength / load - 1) * 30 - (rir ?? 0) - off)) }; };
        // Volume goes up halfway for the chest and quads, to show how the charts line up.
        const sets = item.sets + (day > 91 && ['chest', 'quads'].includes(ex.primary) ? 1 : 0);
        return [{
          id: newId(), exerciseId: ex.id, name: ex.name, primary: ex.primary, secondary: ex.secondary, loadType: ex.loadType, unilateral: ex.unilateral, setupNote: ex.setupNote, plannedSets: sets, skipped: false, firstLoggedAt: start + k * 240_000,
          sets: Array.from({ length: sets }, (_, i): SetEntry => (ex.unilateral ? { id: newId(), weight, left: effort(i), right: effort(i + (rnd() < 0.5 ? 1 : 0)) } : { id: newId(), weight, ...effort(i) })),
        }];
      }),
    });
  }
  await db.sessions.bulkAdd(sessions);
  await db.settings.update('main', { bodyweight: 80, setupComplete: true, setupAt: sessions[0]!.createdAt, browserAcknowledged: true });
};
