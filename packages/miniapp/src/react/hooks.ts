import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { App } from '../sdk/app';
import { Viewport } from '../sdk/viewport';
import { onReadyChange, type HostInfo } from '../transport';
import { useHostPresent, useMiniappRoot } from './MiniappRoot';

// The app injects `window.skkuverse` before the page's script runs, and on Android it can inject it again, or late,
// after a slow load. The host's capabilities never change once it is there, so the one thing that turns the answers
// on is the handshake: `onReadyChange` fires when `App.ready()` resolves, and every hook here follows it. The
// viewport changes on its own (`useViewport`).

/** Whether the page runs in the app: false until the host is there, and true after, with no remount. */
export function useIsInApp(): boolean {
  useMiniappRoot();
  return useHostPresent();
}

/** What the host says about this page, read again when the host arrives. */
export function useCapabilities(): HostInfo {
  useMiniappRoot();
  const inApp = useHostPresent();
  // WHY: `App.info()` builds a new object each call, so it is read when the host's presence changes, not on every render.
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
  // WHY: a miniapp renders on the client only, so the server snapshot is the same read.
  return useSyncExternalStore(onReadyChange, read, read);
}

/** The current viewport, re-rendering when the app reports a change. */
export function useViewport(): Viewport {
  useMiniappRoot();
  const [viewport, setViewport] = useState(Viewport.get);
  useEffect(() => Viewport.subscribe(setViewport), []);
  return viewport;
}
