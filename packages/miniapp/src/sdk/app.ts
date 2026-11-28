import type { PageHostEvents } from '../protocol/events';
import { channel, host, hostInfo, isGranted, listenerCount, MiniappError, notify, subscribe, type HostInfo } from '../transport';
import { watchHost, type HostWatchOptions } from '../watch-host';

/** How long `App.ready` looks for the host, and how often. */
export type ReadyOptions = HostWatchOptions;

/** The events the host sends every page about the app around it. */
export type AppEvent = 'app.back' | 'app.visibility';

/** Tell the host whether the page handles the back button, when that differs from what it was last told. */
function syncInterception(): void {
  const ch = channel();
  const wanted = listenerCount('app.back') > 0;
  if (!host() || wanted === ch.intercepting) return;
  notify('app.interceptBack', { enabled: wanted });
  ch.intercepting = wanted;
}

/**
 * The page and the app around it. Every page uses it, and no manifest has to
 * declare it: the host serves it to any page it hosts.
 */
export const App = {
  /** Whether the page runs inside the app. */
  isSupported: () => isGranted('app.ready'),

  /** What the host says about this page and each capability, or that no host is there. */
  info: hostInfo,

  /**
   * Wait for the host, tell it the page has rendered, and open the page's calls.
   * Call it once the page has rendered its first screen: the host holds every
   * event until it hears this, then delivers them in order.
   *
   * Resolves once the injected host object is there, however late the app
   * injects it, after sending `app.ready`. Rejects with `unsupported` when none
   * appears within `waitMs`, as in a plain browser, and a later call looks
   * again. Every other call throws `not_ready` until this resolves. One page,
   * one handshake: a call while it is pending, or after it resolved, returns
   * the same promise.
   */
  ready(options: ReadyOptions = {}): Promise<HostInfo> {
    const ch = channel();
    if (ch.ready) return ch.ready;
    const promise = new Promise<HostInfo>((resolve, reject) => {
      let stop: (() => void) | undefined;
      stop = watchHost(
        host,
        () => {
          try {
            syncInterception();
            notify('app.ready', {});
          } catch (error) {
            reject(error);
            return;
          }
          ch.readied = true;
          resolve(hostInfo());
        },
        () => {
          stop?.();
          reject(new MiniappError({ code: 'unsupported', message: 'no host appeared: this page is not in the app' }));
        },
        options,
      );
    });
    ch.ready = promise;
    promise.catch(() => {
      if (ch.ready === promise) ch.ready = undefined;
    });
    return promise;
  },

  /** Close the page. */
  close(): void {
    notify('app.close', {});
  },

  /**
   * Listen for what happens to the app around the page, and stop with the
   * function it returns. Needs no `ready()`: the host holds events until the
   * page's `app.ready`.
   *
   * `app.visibility` says the page was hidden or shown, so a page that runs a
   * clock pauses itself while it is hidden. `app.back` says the player pressed
   * Android's back button, and the page decides what it means. The first
   * `app.back` subscriber tells the host the page handles the button, and the
   * last one to stop gives it back: while no one listens, the host does what it
   * does by default, which is to go back in history or close a shell page and
   * to ask a game's player to confirm leaving.
   */
  subscribe<E extends AppEvent>(event: E, handler: (data: PageHostEvents[E]) => void): () => void {
    const off = subscribe(event, handler);
    if (event === 'app.back') syncInterception();
    return () => {
      off();
      if (event === 'app.back') syncInterception();
    };
  },
};
