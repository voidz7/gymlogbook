import { registerSW } from 'virtual:pwa-register';
import { activeSession } from '../db/actions.ts';
import { updateReady } from './hooks.ts';

let apply: ((reload?: boolean) => Promise<void>) | undefined;

/** A new version downloads in the background, then waits. It is only applied from applyUpdate(). */
export const startServiceWorker = () => {
  apply = registerSW({
    onNeedRefresh: () => updateReady.set(true),
    onRegisteredSW: (_url, reg) => {
      if (!reg) return;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {});
      });
    },
  });
};

/** Reloads into the new version, unless a workout is in progress. */
export const applyUpdate = async () => { if (!(await activeSession())) await apply?.(true); };

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const isPhone = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

export const requestPersistence = async (): Promise<boolean | null> => {
  try {
    if (!navigator.storage?.persist) return null;
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch { return null; }
};
