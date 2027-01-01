import { Component, useEffect, useState, type ReactNode } from 'react';
import { activeSession } from './db/actions.ts';
import { isSample } from './db/db.ts';
import { History, LogPast } from './screens/History.tsx';
import { InstallGate, InstallHelp } from './screens/Install.tsx';
import { Onboarding } from './screens/Onboarding.tsx';
import { ExerciseProgress, MuscleProgress, Progress } from './screens/Progress.tsx';
import { EditSession, SessionDetail } from './screens/SessionDetail.tsx';
import { BackupSettings, EditExercise, EditRoutine, ExerciseList, RoutineList, SettingsHome, SplitEditor } from './screens/Settings.tsx';
import { Summary } from './screens/Summary.tsx';
import { Today } from './screens/Today.tsx';
import { Workout } from './screens/Workout.tsx';
import { AskHost, Icon, ToastHost } from './ui/components.tsx';
import { go, useRoute, useSettings } from './ui/hooks.ts';
import { isPhone, isStandalone, requestPersistence } from './ui/pwa.ts';

class ErrorScreen extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  override render() {
    return this.state.error ? (
      <main className="body pad-top"><h1>Something went wrong</h1>
        <p>Your saved data has not been changed. Reopen the app to continue.</p>
        <p className="muted">{this.state.error.message}</p>
        <button className="btn primary" onClick={() => { location.hash = '/'; location.reload(); }}>Reopen</button>
      </main>) : this.props.children;
  }
}

const TABS = [['', 'today', 'Today'], ['progress', 'progress', 'Progress'], ['history', 'history', 'History'], ['settings', 'settings', 'Settings']] as const;

const screenFor = ([a, b, c]: string[]): ReactNode => {
  switch (a) {
    case 'workout': return <Workout />;
    case 'summary': return <Summary id={b!} />;
    case 'progress': return b === 'exercise' && c ? <ExerciseProgress key={c} id={c} /> : b === 'muscle' && c ? <MuscleProgress key={c} id={c} /> : <Progress />;
    case 'history': return b === 'log' ? <LogPast /> : b && c === 'edit' ? <EditSession key={b} id={b} /> : b ? <SessionDetail key={b} id={b} /> : <History />;
    case 'settings':
      return b === 'exercises' ? <ExerciseList /> : b === 'exercise' ? <EditExercise key={c} id={c} /> : b === 'routines' ? <RoutineList />
        : b === 'routine' && c ? <EditRoutine key={c} id={c} /> : b === 'split' ? <SplitEditor /> : b === 'backup' ? <BackupSettings />
          : b === 'install' ? <InstallHelp /> : <SettingsHome />;
    default: return <Today />;
  }
};

const Main = () => {
  const route = useRoute();
  const settings = useSettings();
  const [ready, setReady] = useState(false);
  const setupComplete = settings?.setupComplete;
  // If iOS closed the app during a workout, a cold launch goes straight back to it.
  useEffect(() => {
    activeSession().then((s) => { if (s?.onScreen && !location.hash.startsWith('#/workout')) go('/workout', true); }).finally(() => setReady(true));
  }, []);
  useEffect(() => { if (setupComplete) void requestPersistence(); }, [setupComplete]);
  useEffect(() => { document.querySelector('.body')?.scrollTo(0, 0); }, [route.join('/')]);

  if (!settings || !ready) return null;
  if (!isSample && !isStandalone() && isPhone() && !settings.browserAcknowledged) return <InstallGate />;
  if (!settings.setupComplete) return <Onboarding />;
  const focused = route[0] === 'workout' || route[0] === 'summary' || route[2] === 'edit';
  return <>
    {isSample && <div className="sample-bar">Sample data (development only)</div>}
    {screenFor(route)}
    {!focused && (
      <nav className="tabs" aria-label="Main">
        {TABS.map(([path, icon, label]) => <a key={path} href={`#/${path}`} aria-current={(route[0] ?? '') === path ? 'page' : undefined}><Icon name={icon} />{label}</a>)}
      </nav>
    )}
  </>;
};

export const App = () => <div className="app"><ErrorScreen><Main /><AskHost /><ToastHost /></ErrorScreen></div>;
