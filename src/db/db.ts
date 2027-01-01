import Dexie, { type Table } from 'dexie';
import type { Exercise, Routine, Session, Settings } from '../types.ts';
import { seedExercises, seedRoutines, seedSplit } from './seed.ts';

export class LogbookDB extends Dexie {
  exercises!: Table<Exercise, string>;
  routines!: Table<Routine, string>;
  sessions!: Table<Session, string>;
  settings!: Table<Settings, string>;

  constructor(name = 'gymlogbook') {
    super(name);
    /*
     * SCHEMA MIGRATIONS. Never edit a version that has shipped. To change the shape of saved data, add
     *   this.version(2).stores({ ...only changed tables... }).upgrade(tx => ...)
     * below, then raise BACKUP_VERSION in backup.ts with a matching step, so old backups still restore.
     * The phone runs the upgrade once, the next time the app opens.
     */
    this.version(1).stores({
      exercises: 'id',
      routines: 'id',
      sessions: 'id, status, date',
      settings: 'id',
    });
    // Runs only when the database is created for the very first time.
    this.on('populate', (tx) => {
      tx.table('exercises').bulkAdd(seedExercises());
      tx.table('routines').bulkAdd(seedRoutines());
      tx.table('settings').add(defaultSettings());
    });
  }
}

export const defaultSettings = (): Settings => ({
  id: 'main', split: seedSplit(), bodyweight: null, setupComplete: false, setupAt: null,
  lastBackupAt: null, backupReminderDismissedAt: null, browserAcknowledged: false,
});

/** Development only: ?sample uses a separate database, so generated data can't touch real data. */
export const isSample = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('sample');

export const db = new LogbookDB(isSample ? 'gymlogbook-sample' : 'gymlogbook');
