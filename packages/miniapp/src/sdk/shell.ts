import type { ShellPatch } from '../protocol/shell';
import { isGranted, notify } from '../transport';

/** The bar the app draws around the page. Needs the `shell` capability. */
export const Shell = {
  /** Whether the app lets this page change its bar. */
  isSupported: () => isGranted('shell.set'),

  /**
   * Change the bar mid-session: `header: 'overlay'` to play full-bleed,
   * `statusBar: 'light'` over a dark scene. The initial bar comes from the
   * miniapp's `public/skkuverse.json`, so the first frame never waits for this.
   */
  set(patch: ShellPatch): void {
    notify('shell.set', patch);
  },
};
