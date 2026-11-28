import type { PageHostEvents } from '../protocol/events';
import { channel, handshake, host, hostInfo, isCallable, isGranted, listenerCount, MiniappError, notify, subscribe, surface, type HostInfo } from '../transport';
import { watchHost, type HostWatchOptions } from '../watch-host';

/** How long `App.ready` looks for the host, and how often. */
export type ReadyOptions = HostWatchOptions;

/** The events the host sends every page about the app around it. */
export type AppEvent = 'app.back' | 'app.visibility';

/**
 * Tell the host whether the page handles the back button, when that differs from what it was last told. Not before
 * `ready()`: until then the host keeps its default, and `ready()` announces a subscriber that came first.
 */
function syncInterception(): void {
  const ch = channel();
  const wanted = listenerCount('app.back') > 0;
  if (!ch.readied || wanted === ch.intercepting) return;
  notify('app.interceptBack', { enabled: wanted });
  ch.intercepting = wanted;
}

/**
 * The page and the app around it. Every page uses it, and no manifest has to
 * declare it: the host serves it to any page it hosts.
 */
export const App = {
  /**
   * Whether the page runs inside the app: true once the host object is there, before `ready()` resolves, because
   * `ready()` is what it opens. A page that calls `close()` waits for `ready()` first.
   */
  isSupported: () => isGranted('app.ready'),

  /**
   * Whether `close()` works now: true once `ready()` has resolved, because `close()` throws `not_ready` before. Unlike
   * `isSupported()`, which is true as soon as the host object is there. A page draws its leave button on this.
   */
  canClose: () => isCallable('app.close'),

  /** What the host says about this page and each capability, or that no host is there. */
  info: hostInfo,

  /**
   * Wait for the host, tell it the page has rendered, and open the page's calls.
   * Call it once the page has rendered its first screen: the host holds every
   * event until it hears this, then delivers them in order.
   *
   * Resolves once the injected host object is there, after sending `app.ready`.
   * Rejects with `unsupported` when none appears within `waitMs`, as in a plain
   * browser, so a page can draw its fallback. Every other call throws
   * `not_ready` until the handshake is done, and every other domain's
   * `isSupported()` is false until then.
   *
   * The SDK never stops looking for the host, however late the app injects it
   * (Android can inject it again after a slow load): after the rejection it
   * goes on, slowly, and when the host comes it does the handshake itself, so
   * `isSupported()`, `useSupported` and `onReadyChange` turn on, the events the
   * host held reach the page, and a call to `ready()` resolves. One search runs
   * at a time: a call after a rejection takes over from it, with its own
   * `options`. One page, one handshake: a call while it is pending, or after
   * it resolved, returns the same promise.
   *
   * A page that renders inside `MiniappRoot` need not call it: the root does,
   * once it has mounted.
   */
  ready(options: ReadyOptions = {}): Promise<HostInfo> {
    const ch = channel();
    if (ch.ready) return ch.ready;
    ch.stopSearch?.();
    // Whether a caller still awaits this search's promise. It stops once the promise settles, and the search goes on.
    let waiting = true;
    const promise = new Promise<HostInfo>((resolve, reject) => {
      const giveUp = (message: string) => {
        if (!waiting) return;
        waiting = false;
        reject(new MiniappError({ code: 'unsupported', message }));
      };
      const stop = watchHost(
        host,
        () => {
          const awaited = waiting;
          waiting = false;
          try {
            handshake(() => {
              syncInterception();
              notify('app.ready', {});
            });
          } catch (error) {
            if (awaited) reject(error);
            else surface(error);
            return;
          }
          if (awaited) resolve(hostInfo());
          else ch.ready = Promise.resolve(hostInfo());
        },
        () => giveUp('no host appeared: not in the app'),
        options,
      );
      ch.stopSearch = () => {
        stop();
        giveUp('stopped looking for the host');
      };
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
    if (event === 'app.back') {
      try {
        syncInterception();
      } catch (error) {
        off();
        throw error;
      }
    }
    return () => {
      off();
      if (event === 'app.back') syncInterception();
    };
  },
};

/**
 * End the search for the host when nothing follows its outcome: no `onReadyChange` listener. A call to `ready()` still
 * waiting then rejects with `unsupported`. For `bootGame`'s stop, which a page does not call, and which is for tests
 * and hot reloads.
 */
export function releaseHostSearch(): void {
  const ch = channel();
  if (ch.readyListeners.size === 0) ch.stopSearch?.();
}
