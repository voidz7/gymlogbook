import { dayNumber } from './dates.ts';

export const MIN_SESSIONS = 4;
export const MIN_SPAN_DAYS = 21;

export interface ScorePoint { date: string; score: number }
export type Trend =
  | { ok: true; rate: number; slope: number; intercept: number; sessions: number }
  | { ok: false; sessions: number; sessionsNeeded: number; daysNeeded: number };

/**
 * Linear trend of session scores as % change per 4 weeks, relative to the average score in the range.
 * `intercept` is the fitted score on day 0 (see dayNumber), for drawing the line.
 */
export const calculateTrend = (points: ScorePoint[]): Trend => {
  const xs = points.map((p) => dayNumber(p.date));
  const n = points.length;
  const span = n ? Math.max(...xs) - Math.min(...xs) : 0;
  if (n < MIN_SESSIONS || span < MIN_SPAN_DAYS) {
    // Enough sessions but too short a period still needs one more, later session.
    return { ok: false, sessions: n, sessionsNeeded: Math.max(MIN_SESSIONS - n, 1), daysNeeded: Math.max(MIN_SPAN_DAYS - span, 0) };
  }
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = points.reduce((a, p) => a + p.score, 0) / n;
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (points[i]!.score - my), 0) / sxx;
  return { ok: true, rate: my === 0 ? 0 : ((slope * 28) / my) * 100, slope, intercept: my - slope * mx, sessions: n };
};

export const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

export type Pace = 'faster' | 'typical' | 'slower';
/** Fewer rates than this and a median says nothing useful, so no label is given. */
export const MIN_RATES_FOR_LABELS = 3;
/** Typical = within 0.5 points of the median, or within 25% of it if that is wider. */
export const paceLabel = (rate: number, allRates: number[]): Pace | null => {
  if (allRates.length < MIN_RATES_FOR_LABELS) return null;
  const m = median(allRates)!;
  const band = Math.max(0.5, Math.abs(m) * 0.25);
  return rate > m + band ? 'faster' : rate < m - band ? 'slower' : 'typical';
};
