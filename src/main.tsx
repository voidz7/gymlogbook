import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { isSample } from './db/db.ts';
import { startServiceWorker } from './ui/pwa.ts';
import { watchKeyboard } from './ui/viewport.ts';
import 'uplot/dist/uPlot.min.css';
import './styles.css';

// Development only. This whole branch is removed from the production build.
if (import.meta.env.DEV && isSample) await (await import('./dev/sample.ts')).loadSample();
if (import.meta.env.PROD) startServiceWorker();
watchKeyboard();
createRoot(document.getElementById('root')!).render(<App />);
