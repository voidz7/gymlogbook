import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Marker, MarkerShape } from '../types.ts';
import { num } from './format.ts';

const PATHS = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7', close: 'M6 6l12 12M18 6L6 18',
  list: 'M4 6h16M4 12h16M4 18h16', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 13l5 5L19 7', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',
  today: 'M5 9v6M8 6v12M16 6v12M19 9v6M8 12h8', progress: 'M4 19V5M4 19h16M7 15l4-5 3 3 6-7',
  history: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
} as const;
export const Icon = ({ name, size = 24 }: { name: keyof typeof PATHS; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
);

export const IconButton = ({ icon, label, onClick, disabled, className = '' }: { icon: keyof typeof PATHS; label: string; onClick: () => void; disabled?: boolean; className?: string }) => (
  <button type="button" className={`icon-btn ${className}`} aria-label={label} onClick={onClick} disabled={disabled}><Icon name={icon} /></button>
);

const SHAPES: Record<MarkerShape, ReactNode> = {
  circle: <circle cx="16" cy="16" r="14" fill="var(--accent)" />,
  square: <rect x="3.5" y="3.5" width="25" height="25" fill="none" stroke="var(--text)" strokeWidth="2.5" />,
  diamond: <path d="M16 1L31 16 16 31 1 16z" fill="var(--blue)" />,
  hexagon: <path d="M9 3h14l7 13-7 13H9L2 16z" fill="none" stroke="var(--accent)" strokeWidth="2.5" />,
};
export const MARKER_SHAPES = Object.keys(SHAPES) as MarkerShape[];
export const MarkerIcon = ({ marker, size = 32 }: { marker: Marker; size?: number }) => (
  <svg className="marker" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    {SHAPES[marker.shape]}
    <text x="16" y="21.5" textAnchor="middle" fontSize="15" fontWeight="800" fill={marker.shape === 'circle' || marker.shape === 'diamond' ? 'var(--bg)' : 'var(--text)'}>{marker.letter}</text>
  </svg>
);

/** One screen: fixed header, scrolling body, optional footer that stays above the keyboard. */
export const Screen = ({ title, back, action, footer, children, className = '' }: { title: ReactNode; back?: string; action?: ReactNode; footer?: ReactNode; children: ReactNode; className?: string }) => (
  <>
    <header className="top">
      {back && <a className="icon-btn" href={`#${back}`} aria-label="Back"><Icon name="back" /></a>}
      <h1>{title}</h1>
      {action}
    </header>
    <main className={`body ${className}`}>{children}</main>
    {footer && <footer className="foot">{footer}</footer>}
  </>
);

export const Segmented = <T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) => (
  <div className="segmented" role="group" aria-label={label}>
    {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
  </div>
);

/**
 * Keeps what you type exactly as typed ("12." stays "12."), and reports the number on every keystroke.
 * Accepts a comma as the decimal point. Uses text inputs because number inputs misbehave on iPhone.
 */
export const NumberInput = ({ value, onChange, label, decimal = false, unit, id, className = '' }: { value: number | null; onChange: (n: number | null) => void; label: string; decimal?: boolean; unit?: string; id?: string; className?: string }) => {
  const parse = (t: string) => (t === '' || t === '.' ? null : Number(t.replace(',', '.')));
  const show = (v: number | null) => (v === null ? '' : num(v));
  const [text, setText] = useState(show(value));
  const sent = useRef(value);
  useEffect(() => {
    // Follow changes made elsewhere (such as tapping last time's weight) without disturbing typing.
    if (value !== sent.current) { sent.current = value; setText(show(value)); }
  }, [value]);
  return (
    <span className={`num ${className}`}>
      <input id={id} type="text" inputMode={decimal ? 'decimal' : 'numeric'} autoComplete="off" autoCorrect="off" aria-label={label} value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const t = e.target.value.replace(',', '.');
          if (!(decimal ? /^\d{0,4}(\.\d{0,2})?$/ : /^\d{0,3}$/).test(t)) return;
          setText(t); sent.current = parse(t); onChange(sent.current);
        }} />
      {unit && <span className="unit" aria-hidden="true">{unit}</span>}
    </span>
  );
};

export const Sheet = ({ title, onClose, children, full = false }: { title: string; onClose: () => void; children: ReactNode; full?: boolean }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); d.focus(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} tabIndex={-1} className={full ? 'sheet full' : 'sheet'} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet-inner">
        <div className="sheet-head"><h2>{title}</h2><IconButton icon="close" label="Close" onClick={onClose} /></div>
        <div className="sheet-body">{children}</div>
      </div>
    </dialog>
  );
};

interface Ask { title: string; body?: ReactNode; confirm: string; cancel?: string; danger?: boolean }
let openAsk: ((a: Ask & { done: (ok: boolean) => void }) => void) | undefined;
/** Promise-based confirmation, so an action reads top to bottom. */
export const ask = (a: Ask): Promise<boolean> => new Promise((done) => openAsk?.({ ...a, done }));
export const AskHost = () => {
  const [a, setA] = useState<(Ask & { done: (ok: boolean) => void }) | null>(null);
  openAsk = setA;
  if (!a) return null;
  const end = (ok: boolean) => { setA(null); a.done(ok); };
  return (
    <Sheet title={a.title} onClose={() => end(false)}>
      {a.body && <div className="stack">{a.body}</div>}
      <div className="stack actions">
        <button type="button" className={`btn ${a.danger ? 'danger' : 'primary'}`} onClick={() => end(true)}>{a.confirm}</button>
        <button type="button" className="btn" onClick={() => end(false)}>{a.cancel ?? 'Cancel'}</button>
      </div>
    </Sheet>
  );
};

let say: ((t: string) => void) | undefined;
export const toast = (t: string) => say?.(t);
export const ToastHost = () => {
  const [t, setT] = useState('');
  say = setT;
  useEffect(() => { if (t) { const id = setTimeout(() => setT(''), 3500); return () => clearTimeout(id); } }, [t]);
  return <div className="toast" role="status" hidden={!t}>{t}</div>;
};
