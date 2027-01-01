import type { Effort, LoadType, SetEntry } from '../types.ts';
import { isUnilateralSet } from '../types.ts';
import { isSetComplete } from '../calc/strength.ts';
import { NumberInput, Icon } from './components.tsx';
import { formatReps, formatRir, formatSetRir, formatWeight } from './format.ts';

const RIRS = [0, 1, 2, 3, 4];

const EffortLine = ({ name, side, effort, onChange }: { name: string; side?: 'L' | 'R'; effort: Effort; onChange: (e: Partial<Effort>) => void }) => (
  <div className="effort">
    {side && <span className="side" aria-hidden="true">{side}</span>}
    <NumberInput label={`${name} reps`} value={effort.reps} onChange={(reps) => onChange({ reps })} />
    <div className="rir" role="group" aria-label={`${name} reps in reserve`}>
      {RIRS.map((r) => (
        <button key={r} type="button" aria-label={`${name} RIR ${formatRir(r)}`} aria-pressed={effort.rir === r} onClick={() => onChange({ rir: effort.rir === r ? null : r })}>{formatRir(r)}</button>
      ))}
    </div>
  </div>
);

interface Props {
  set: SetEntry;
  number: number;
  loadType: LoadType;
  /** The matching set from last time, with the load type it was recorded under. */
  last?: { set: SetEntry; loadType: LoadType } | undefined;
  onChange: (change: (s: SetEntry) => void) => void;
  onRemove?: () => void;
}

export const SetRow = ({ set, number, loadType, last, onChange, onRemove }: Props) => {
  const name = `Set ${number}`;
  const canCopy = last !== undefined && last.set.weight !== null;
  return (
    <section className="set" aria-label={name}>
      <div className="set-top">
        <span className={`set-no ${isSetComplete(set, { loadType }) ? 'done' : ''}`}><small>Set</small>{number}</span>
        <NumberInput decimal label={`${name} ${loadType === 'bodyweight' ? 'added weight' : 'weight'}`} value={set.weight} onChange={(w) => onChange((s) => { s.weight = w; })} unit={loadType === 'bodyweight' ? '+ kg' : 'kg'} className="weight" />
        {last && (
          <button type="button" className="last" disabled={!canCopy} aria-label={`Last time ${formatWeight(last.set.weight, last.loadType)}, ${formatReps(last.set)} reps, ${formatSetRir(last.set)}.${canCopy ? ' Copy weight' : ''}`} onClick={() => onChange((s) => { s.weight = last.set.weight; })}>
            <strong>{formatWeight(last.set.weight, last.loadType)}</strong>
            <span className="last-reps">{isUnilateralSet(last.set) ? `${formatReps(last.set)}` : `× ${formatReps(last.set)}`}</span>
            <span>{lastRir(last.set)}</span>
          </button>
        )}
        {onRemove && <button type="button" className="icon-btn" aria-label={`Remove ${name.toLowerCase()}`} onClick={onRemove}><Icon name="close" /></button>}
      </div>
      <div className="effort-head" aria-hidden="true"><span>Reps</span><span>RIR (reps in reserve)</span></div>
      {isUnilateralSet(set) ? <>
        <EffortLine name={`${name} left`} side="L" effort={set.left} onChange={(e) => onChange((s) => { if (isUnilateralSet(s)) Object.assign(s.left, e); })} />
        <EffortLine name={`${name} right`} side="R" effort={set.right} onChange={(e) => onChange((s) => { if (isUnilateralSet(s)) Object.assign(s.right, e); })} />
      </> : <EffortLine name={name} effort={set} onChange={(e) => onChange((s) => { Object.assign(s, e); })} />}
    </section>
  );
};
const lastRir = (s: SetEntry) => (formatSetRir(s) === 'RIR not logged' ? 'RIR –' : formatSetRir(s));
