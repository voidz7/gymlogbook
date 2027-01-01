import { patchSettings } from '../db/actions.ts';
import { Screen } from '../ui/components.tsx';

const Steps = () => (
  <ol className="steps">
    <li>Open this page in <strong>Safari</strong>.</li>
    <li>Tap the <strong>Share</strong> button (a square with an arrow pointing up). You may need to tap <strong>•••</strong> first.</li>
    <li>Scroll down and tap <strong>Add to Home Screen</strong>. If you see “Open as Web App”, leave it on.</li>
    <li>Tap <strong>Add</strong>, then open <strong>Logbook</strong> from your Home Screen.</li>
  </ol>
);

export const InstallGate = () => (
  <main className="body pad-top stack">
    <h1>Install before you log</h1>
    <p>You’re in a browser tab. The installed app may keep its data separately, so workouts logged here might not appear there.</p>
    <Steps />
    <button className="btn" onClick={() => patchSettings({ browserAcknowledged: true })}>Use the browser anyway</button>
  </main>
);

export const InstallHelp = () => (
  <Screen title="Install on iPhone" back="/settings"><div className="stack"><Steps />
    <p className="muted">Already logged workouts in a browser tab? Export a backup there, then restore it in the installed app.</p></div></Screen>
);
