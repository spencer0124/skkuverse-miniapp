import { useEffect, useState, useSyncExternalStore } from 'react';
import { App } from '../sdk/app';
import { Viewport } from '../sdk/viewport';
import { onReadyChange, type HostInfo } from '../transport';
import { useMiniappRoot } from './MiniappRoot';

// The app injects `window.skkuverse` before the page's script runs, so whether
// the page is in the app, and what it grants, cannot change during a page's
// life: each is read once, on mount. Two things do change: whether a call works
// yet, which turns on when `App.ready()` resolves (`useSupported`), and the
// viewport (`useViewport`).

export function useIsInApp(): boolean {
  useMiniappRoot();
  return useState(App.isSupported)[0];
}

export function useCapabilities(): HostInfo {
  useMiniappRoot();
  return useState(App.info)[0];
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
