/** Calendar dates are 'YYYY-MM-DD' strings in local time, so travel and daylight saving can't move a session. */
const pad = (n: number) => String(n).padStart(2, '0');
export const toDateString = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (): string => toDateString(new Date());

/** Whole days since 1970-01-01. */
export const dayNumber = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round(Date.UTC(y!, m! - 1, d!) / 86_400_000);
};
export const fromDayNumber = (n: number): string => new Date(n * 86_400_000).toISOString().slice(0, 10);
export const addDays = (date: string, days: number): string => fromDayNumber(dayNumber(date) + days);
/** Monday of the week containing the date. 1970-01-01 was a Thursday. */
export const weekStart = (date: string): string => {
  const n = dayNumber(date);
  return fromDayNumber(n - ((((n + 3) % 7) + 7) % 7));
};
export const isValidDate = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(dayNumber(v)) && fromDayNumber(dayNumber(v)) === v;

export type RangeKey = '4w' | '12w' | 'year' | 'all';
export const RANGES: [RangeKey, string][] = [['4w', '4 weeks'], ['12w', '12 weeks'], ['year', 'This year'], ['all', 'All time']];
/** First date included in the range, or null for all time. */
export const rangeStart = (range: RangeKey, now: string): string | null =>
  range === '4w' ? addDays(now, -27) : range === '12w' ? addDays(now, -83) : range === 'year' ? `${now.slice(0, 4)}-01-01` : null;
