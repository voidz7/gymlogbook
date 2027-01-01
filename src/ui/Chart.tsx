import { useEffect, useRef } from 'react';
import uPlot from 'uplot';

export interface Series {
  label: string;
  values: (number | null)[];
  color: string;
  dash?: number[];
  bars?: boolean;
  /** Points drawn as an empty ring instead of a solid dot (RIR not logged). */
  hollow?: boolean[];
  /** Plain reference line: no dots, not selectable. */
  guide?: boolean;
}
interface Props {
  label: string;
  x: number[];
  series: Series[];
  height?: number;
  /** Shared time limits, so charts stacked on top of each other line up. */
  range?: [number, number];
  selected?: number | null;
  onSelect?: (index: number) => void;
  zero?: boolean;
  hideDates?: boolean;
}

const MUTED = '#a9ada0', GRID = '#22241f', BG = '#0b0c0a', TEXT = '#f5f6f0';
const DAY = 86_400;
const FONT = '13px -apple-system, system-ui, sans-serif';
/** Month starts for long ranges, evenly spaced days for short ones. */
const dateSplits = (lo: number, hi: number): number[] => {
  const days = (hi - lo) / DAY, out: number[] = [];
  if (days > 75) {
    const step = [1, 2, 3, 6, 12, 24].find((s) => days / 30.4 / s <= 6) ?? 60;
    const d = new Date(lo * 1000);
    for (let m = new Date(d.getFullYear(), d.getMonth(), 1, 12); m.getTime() / 1000 <= hi; m = new Date(m.getFullYear(), m.getMonth() + 1, 1, 12)) {
      if (m.getTime() / 1000 >= lo && (m.getFullYear() * 12 + m.getMonth()) % step === 0) out.push(m.getTime() / 1000);
    }
  } else {
    const step = [1, 2, 3, 7, 14].find((s) => days / s <= 5) ?? 21;
    for (let t = lo; t <= hi; t += step * DAY) out.push(t);
  }
  return out;
};
const tick = (d: Date, months: boolean) => months
  ? d.toLocaleDateString('en-GB', d.getMonth() === 0 ? { month: 'short', year: '2-digit' } : { month: 'short' })
  : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export const Chart = ({ label, x, series, height = 190, range, selected, onSelect, zero = false, hideDates = false }: Props) => {
  const host = useRef<HTMLDivElement>(null);
  const plot = useRef<uPlot | null>(null);
  const sel = useRef<number | null>(null);
  const pick = useRef(onSelect);
  sel.current = selected ?? null;
  pick.current = onSelect;
  const key = JSON.stringify([x, series, height, range, zero, hideDates]);

  useEffect(() => {
    const el = host.current!;
    const lo = range?.[0] ?? x[0] ?? 0, hi = range?.[1] ?? x.at(-1) ?? 0;
    const pad = Math.max((hi - lo) * 0.03, 2 * DAY);
    const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
    const min = Math.min(...all), max = Math.max(...all), room = Math.max((max - min) * 0.15, Math.abs(max) * 0.02, 0.5);
    const drawMarks = (u: uPlot) => {
      const c = u.ctx, r = devicePixelRatio;
      c.save();
      c.setLineDash([]);
      if (sel.current !== null && x[sel.current] !== undefined) {
        const px = u.valToPos(x[sel.current]!, 'x', true);
        c.strokeStyle = MUTED; c.lineWidth = r; c.beginPath(); c.moveTo(px, u.bbox.top); c.lineTo(px, u.bbox.top + u.bbox.height); c.stroke();
      }
      const size = x.length > 45 ? 3 : 4;
      for (const s of series) if (!s.bars && !s.guide) s.values.forEach((v, i) => {
        if (v === null) return;
        const on = sel.current === i;
        c.beginPath(); c.arc(u.valToPos(x[i]!, 'x', true), u.valToPos(v, 'y', true), (on ? size + 2.5 : size) * r, 0, Math.PI * 2);
        c.fillStyle = s.hollow?.[i] ? BG : s.color; c.strokeStyle = on ? TEXT : s.hollow?.[i] ? s.color : BG; c.lineWidth = 1.75 * r;
        c.fill(); c.stroke();
      });
      c.restore();
    };
    const bars = uPlot.paths.bars!({ size: [0.7, 20], radius: 0.2 });
    const u = new uPlot({
      width: el.clientWidth, height, padding: [10, 6, 0, 0], legend: { show: false },
      cursor: { show: true, x: false, y: false, points: { show: false }, drag: { x: false, y: false } },
      scales: { x: { time: true, range: [lo - pad, hi + pad] }, y: { range: zero ? [0, Math.max(Math.ceil(max * 1.15), 1)] : [min - room, max + room] } },
      axes: [
        { stroke: MUTED, font: FONT, grid: { show: false }, ticks: { show: false }, size: hideDates ? 6 : 28, splits: () => dateSplits(lo - (hi === lo ? 0 : pad / 2), hi + pad / 2), values: (_u, v) => v.map((t) => (hideDates ? '' : tick(new Date(t * 1000), hi - lo + pad > 75 * DAY))) },
        { stroke: MUTED, font: FONT, grid: { stroke: GRID, width: 1 }, ticks: { show: false }, size: 46, space: 36, ...(zero && { incrs: [1, 2, 5, 10, 20, 50, 100] }), values: (_u, v) => v.map((n) => String(Number(n.toFixed(2)))) },
      ],
      series: [{}, ...series.map((s): uPlot.Series => ({
        label: s.label, stroke: s.color, width: s.guide ? 1.5 : 2, points: { show: false }, spanGaps: true,
        ...(s.dash && { dash: s.dash }), ...(s.bars && { fill: s.color, width: 0, paths: bars }),
      }))],
      hooks: { draw: [drawMarks] },
    }, [x, ...series.map((s) => s.values)] as uPlot.AlignedData, el);
    plot.current = u;
    const tap = (e: MouseEvent) => {
      if (!pick.current) return;
      const px = e.clientX - u.over.getBoundingClientRect().left;
      let best = -1, dist = Infinity;
      x.forEach((t, i) => {
        if (!series.some((s) => !s.guide && s.values[i] !== null)) return;
        const d = Math.abs(u.valToPos(t, 'x') - px);
        if (d < dist) { dist = d; best = i; }
      });
      if (best >= 0) pick.current(best);
    };
    u.over.addEventListener('click', tap);
    const ro = new ResizeObserver(() => { if (el.clientWidth && el.clientWidth !== u.width) u.setSize({ width: el.clientWidth, height }); });
    ro.observe(el);
    return () => { ro.disconnect(); u.destroy(); plot.current = null; };
  }, [key]);
  useEffect(() => { plot.current?.redraw(false); }, [selected]);

  return <div ref={host} className="chart" role="img" aria-label={label} style={{ height }} />;
};

export const Legend = ({ items }: { items: { label: string; color: string; dash?: boolean; hollow?: boolean }[] }) => (
  <div className="legend">{items.map((i) => (
    <span key={i.label}><svg width="26" height="12" aria-hidden="true">{i.hollow ? <circle cx="13" cy="6" r="4" fill="none" stroke={i.color} strokeWidth="2" /> : <line x1="1" y1="6" x2="25" y2="6" stroke={i.color} strokeWidth="2.5" strokeDasharray={i.dash ? '6 4' : undefined} />}</svg>{i.label}</span>
  ))}</div>
);
export const ACCENT = '#d4ff3a', BLUE = '#5aa9ff', GUIDE = MUTED;
