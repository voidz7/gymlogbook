import { dayNumber, today } from '../calc/dates.ts';
import type { Trend } from '../calc/trend.ts';
import { isUnilateralSet, type LoadType, type SetEntry } from '../types.ts';

export const num = (n: number, digits = 2): string => String(Number(n.toFixed(digits))).replace('-', '−');
export const plural = (n: number, one: string, many = `${one}s`): string => `${num(n)} ${n === 1 ? one : many}`;
export const pct = (n: number): string => { const r = n.toFixed(1); return `${Number(r) > 0 ? '+' : ''}${r.replace('-', '−').replace(/^−0\.0$/, '0.0')}%`; };

const local = (date: string) => { const [y, m, d] = date.split('-').map(Number); return new Date(y!, m! - 1, d!, 12); };
/** Local noon in seconds, for chart axes. */
export const chartTime = (date: string): number => local(date).getTime() / 1000;
export const formatDate = (date: string, weekday = true): string => local(date).toLocaleDateString('en-GB', {
  ...(weekday && { weekday: 'short' }), day: 'numeric', month: 'short', ...(date.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }),
});
export const formatMonth = (date: string): string => local(date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
export const ago = (date: string): string => {
  const d = dayNumber(today()) - dayNumber(date);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : d < 70 ? `${Math.round(d / 7)} weeks ago` : `${Math.round(d / 30.4)} months ago`;
};
export const formatDuration = (ms: number): string => {
  const min = Math.max(0, Math.round(ms / 60_000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
};

export const formatRir = (rir: number | null): string => (rir === null ? '–' : rir >= 4 ? '4+' : String(rir));
export const formatWeight = (weight: number | null, type: LoadType): string =>
  type === 'bodyweight' ? (weight ? `BW + ${num(weight)}` : 'BW') : weight === null ? '–' : `${num(weight)} kg`;
export const formatReps = (s: SetEntry): string => (isUnilateralSet(s) ? `L ${s.left.reps ?? '–'} / R ${s.right.reps ?? '–'}` : String(s.reps ?? '–'));
export const formatSetRir = (s: SetEntry): string => isUnilateralSet(s)
  ? (s.left.rir === null && s.right.rir === null ? 'RIR not logged' : `RIR L ${formatRir(s.left.rir)} / R ${formatRir(s.right.rir)}`)
  : s.rir === null ? 'RIR not logged' : `RIR ${formatRir(s.rir)}`;
export const formatSet = (s: SetEntry, type: LoadType): string => `${formatWeight(s.weight, type)} × ${formatReps(s)}`;

export const needsText = (t: Extract<Trend, { ok: false }>): string =>
  `${plural(t.sessionsNeeded, 'more session')} needed${t.daysNeeded > 0 ? ', covering at least 3 weeks' : ''}`;
