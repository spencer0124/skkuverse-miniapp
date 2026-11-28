import type { ShellPatch } from '../protocol/shell';
import { isCallable, notify } from '../transport';

/** The bar the app draws around the page. Needs the `shell` capability. */
export const Shell = {
  /** Whether the app lets this page change its bar: true once `App.ready()` has resolved and the app grants `shell`. */
  isSupported: () => isCallable('shell.set'),

  /**
   * Change the bar mid-session: `header: 'overlay'` to play full-bleed,
   * `statusBar: 'light'` over a dark scene. The initial bar comes from the
   * miniapp's `public/skkuverse.json`, so the first frame never waits for this.
   */
  set(patch: ShellPatch): void {
    notify('shell.set', patch);
  },
};
