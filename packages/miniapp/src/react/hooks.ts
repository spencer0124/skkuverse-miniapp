import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { App } from '../sdk/app';
import { Viewport } from '../sdk/viewport';
import { onReadyChange, type HostInfo } from '../transport';
import { useHostPresent, useMiniappRoot } from './MiniappRoot';

/** Whether the page runs in the app: false until the host is there, and true after, with no remount. */
export function useIsInApp(): boolean {
  useMiniappRoot();
  return useHostPresent();
}

/** What the host says about this page, read again when the host arrives. */
export function useCapabilities(): HostInfo {
  useMiniappRoot();
  const inApp = useHostPresent();
  return useMemo(App.info, [inApp]);
}

/**
 * Whether a domain's calls work now: `useSupported(CampusMap)`. False until
 * `App.ready()` resolves, and the component renders again when it does. A
 * button that calls the domain must not be drawn otherwise.
 */
export function useSupported(domain: { isSupported(): boolean }): boolean {
  useMiniappRoot();
  const read = () => domain.isSupported();
  return useSyncExternalStore(onReadyChange, read, read);
}

/** The current viewport, re-rendering when the app reports a change. */
export function useViewport(): Viewport {
  useMiniappRoot();
  const [viewport, setViewport] = useState(Viewport.get);
  useEffect(() => Viewport.subscribe(setViewport), []);
  return viewport;
}
