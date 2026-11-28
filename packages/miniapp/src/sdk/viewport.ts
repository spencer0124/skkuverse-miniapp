import { ZERO_VIEWPORT, type Viewport as ViewportState } from '../protocol/viewport';
import { host, isInApp, subscribe } from '../transport';

export type Viewport = ViewportState;

/** Where content may go, relative to the WebView. */
export const Viewport = {
  /** Whether the app reports the viewport: true once the host object is there, and reading it needs no `App.ready()`. Outside it every inset is zero. */
  isSupported: isInApp,

  /**
   * The current viewport. Prefer the CSS variables (`var(--sv-inset-top)`) for
   * layout, which the app keeps current; read this for canvas games and other
   * layout in script.
   */
  get(): Viewport {
    return host()?.getViewport() ?? ZERO_VIEWPORT;
  },

  /** Call `handler` with the new viewport whenever it changes: rotation, shell changes. Returns the function that stops it. */
  subscribe(handler: (viewport: Viewport) => void): () => void {
    return subscribe('viewport.changed', handler);
  },
};
