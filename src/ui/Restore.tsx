import { useRef } from 'react';
import { toDateString } from '../calc/dates.ts';
import { BackupError, parseBackup, restoreBackup, summarize } from '../db/backup.ts';
import { db } from '../db/db.ts';
import { ask, toast } from './components.tsx';
import { formatDate, plural } from './format.ts';

export const RestoreButton = ({ onDone, disabled }: { onDone?: () => void; disabled?: boolean }) => {
  const input = useRef<HTMLInputElement>(null);
  const restore = async (file: File) => {
    try {
      const backup = parseBackup(await file.text());
      const s = summarize(backup);
      const here = await db.sessions.where('status').equals('completed').count();
      const ok = await ask({
        title: 'Replace everything with this backup?', danger: true, confirm: 'Replace my data',
        body: <>
          <dl className="facts">
            <dt>Backup made</dt><dd>{formatDate(toDateString(new Date(s.exportedAt)))}</dd>
            <dt>Sessions</dt><dd>{s.sessions}{s.from && s.to ? ` (${formatDate(s.from, false)} to ${formatDate(s.to, false)})` : ''}</dd>
            <dt>Sets</dt><dd>{s.sets}</dd>
            <dt>Exercises</dt><dd>{s.exercises}</dd>
            <dt>Routines</dt><dd>{s.routines.join(', ') || 'None'}</dd>
            {s.inProgress && <><dt>In progress</dt><dd>1 workout</dd></>}
          </dl>
          <p>{here ? `The ${plural(here, 'session')} on this phone will be replaced. This can’t be undone.` : 'There are no sessions on this phone yet.'}</p>
        </>,
      });
      if (!ok) return;
      await restoreBackup(backup);
      toast('Backup restored');
      onDone?.();
    } catch (e) {
      await ask({ title: 'Backup not restored', confirm: 'OK', cancel: 'Close', body: <><p>{e instanceof BackupError ? e.message : 'The file could not be read.'}</p><p>Your existing data has not been changed.</p></> });
    }
  };
  return <>
    <button type="button" className="btn" disabled={disabled} onClick={() => input.current!.click()}>Restore from a backup file</button>
    <input ref={input} type="file" accept=".json,application/json" hidden aria-label="Backup file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f); }} />
  </>;
};
