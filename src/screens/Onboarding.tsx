import { useState } from 'react';
import { today } from '../calc/dates.ts';
import { completeSetup } from '../db/actions.ts';
import { NumberInput, Segmented } from '../ui/components.tsx';
import { RestoreButton } from '../ui/Restore.tsx';
import { go } from '../ui/hooks.ts';

const Baseline = ({ name, date, on, setDate, setOn }: { name: string; date: string; on: boolean; setDate: (d: string) => void; setOn: (v: boolean) => void }) => (
  <div className="stack rule">
    <h3>{name} baseline</h3>
    <Segmented label={`${name} baseline`} value={on ? 'yes' : 'no'} onChange={(v) => setOn(v === 'yes')} options={[['yes', 'Import'], ['no', 'Skip']]} />
    {on && <label className="field">Roughly when did you do it?<input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} /></label>}
  </div>
);

export const Onboarding = () => {
  const [bw, setBw] = useState<number | null>(null);
  const [upper, setUpper] = useState(''), [lower, setLower] = useState('');
  const [upperOn, setUpperOn] = useState(true), [lowerOn, setLowerOn] = useState(true);
  const dateOk = (on: boolean, d: string) => !on || (d !== '' && d <= today());
  const bwOk = bw !== null && bw >= 20 && bw <= 400;
  const ok = bwOk && dateOk(upperOn, upper) && dateOk(lowerOn, lower);
  return <>
    <main className="body pad-top stack">
      <h1>Set up your logbook</h1>
      <p>Your Upper and Lower routines are ready. Everything stays on this phone.</p>
      <div className="field"><label htmlFor="bw">Your bodyweight</label>
        <NumberInput id="bw" decimal label="Your bodyweight" unit="kg" value={bw} onChange={setBw} className="weight" /></div>
      <p className="muted">The results you already have can be imported as a first session, so your next workout has something to compare with. RIR is left blank.</p>
      <Baseline name="Upper" date={upper} on={upperOn} setDate={setUpper} setOn={setUpperOn} />
      <Baseline name="Lower" date={lower} on={lowerOn} setDate={setLower} setOn={setLowerOn} />
      <div className="stack rule"><h3>Moving from another phone?</h3><RestoreButton onDone={() => go('/', true)} /></div>
    </main>
    <footer className="foot"><div className="stack wide">
      {!ok && <p className="muted center">{!bwOk ? 'Enter your bodyweight to continue.' : 'Choose a date, or skip that baseline.'}</p>}
      <button className="btn primary" disabled={!ok} onClick={() => completeSetup(bw!, { upper: upperOn ? upper : null, lower: lowerOn ? lower : null })}>Start using the logbook</button>
    </div></footer>
  </>;
};
