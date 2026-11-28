import { useEffect, useState } from 'react';
import { App } from '../sdk/app';
import { Viewport } from '../sdk/viewport';
import type { HostInfo } from '../transport';
import { useMiniappRoot } from './MiniappRoot';

// The app injects `window.skkuverse` before the page's script runs, so whether
// the page is in the app, and what it grants, cannot change during a page's
// life. Each is read once, on mount. The viewport does change, and is followed.

export function useIsInApp(): boolean {
  useMiniappRoot();
  return useState(App.isSupported)[0];
}

export function useCapabilities(): HostInfo {
  useMiniappRoot();
  return useState(App.info)[0];
}

/**
 * Whether the app serves a domain to this page: `useSupported(Map)`. A button
 * that calls the domain must not be drawn otherwise.
 */
export function useSupported(domain: { isSupported(): boolean }): boolean {
  useMiniappRoot();
  return useState(() => domain.isSupported())[0];
}

/** The current viewport, re-rendering when the app reports a change. */
export function useViewport(): Viewport {
  useMiniappRoot();
  const [viewport, setViewport] = useState(Viewport.get);
  useEffect(() => Viewport.subscribe(setViewport), []);
  return viewport;
}
