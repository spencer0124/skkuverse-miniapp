import { isCallable, notify } from '../transport';

/** Other miniapps. Needs the `miniapp` capability. */
export const Miniapp = {
  /** Whether the app can open another miniapp for this page: true once `App.ready()` has resolved and the app grants `miniapp`. */
  isSupported: () => isCallable('miniapp.open'),

  /** Open another registered miniapp. `target` is `<id>[/path]`, as in `skkuverse://m/<id>`. */
  open(target: string): void {
    notify('miniapp.open', { target });
  },
};
