import type { HostGlobal } from './protocol/host';

/** How often `watchHost` looks for the host while it is not there yet. */
export const HOST_POLL_MS = 50;
/**
 * How long `watchHost` looks every `HOST_POLL_MS` before it says the host did not come.
 * WHY: Android can run the host's first bootstrap on a document it then replaces, and the app injects it again once
 * loading ends, which a slow network makes late. 10 s covers that and still bounds a plain browser's wait.
 */
export const HOST_WAIT_MS = 10_000;
/** How often `watchHost` keeps looking for the host after `HOST_WAIT_MS`. */
export const HOST_SLOW_POLL_MS = 1_000;

export interface HostWatchOptions {
  /** Defaults to `HOST_POLL_MS`. */
  pollMs?: number;
  /** Defaults to `HOST_WAIT_MS`. */
  waitMs?: number;
  /** Defaults to `HOST_SLOW_POLL_MS`. */
  slowPollMs?: number;
}

/**
 * Look for the host: every `pollMs` for `waitMs`, then every `slowPollMs`, and on `load` and `pageshow`, which is when
 * a late bootstrap lands. `onHost` runs once, when `find` returns it, and ends the search. `onTimeout` runs once if
 * the host has not come after `waitMs`, and the search goes on unless it stops it. Without a window it runs at once
 * and the search ends. Returns the function that ends the search.
 */
export function watchHost(
  find: () => HostGlobal | undefined,
  onHost: (host: HostGlobal) => void,
  onTimeout: () => void,
  options: HostWatchOptions = {},
): () => void {
  const pollMs = options.pollMs ?? HOST_POLL_MS;
  const slowPollMs = options.slowPollMs ?? HOST_SLOW_POLL_MS;
  const hasWindow = typeof window !== 'undefined';
  let left = Math.max(0, Math.ceil((options.waitMs ?? HOST_WAIT_MS) / pollMs));
  let searching = true;
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const stop = () => {
    searching = false;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    if (!hasWindow) return;
    window.removeEventListener('load', onPageEvent);
    window.removeEventListener('pageshow', onPageEvent);
  };

  /** Whether the search is over: the host is there. */
  const check = (): boolean => {
    const found = find();
    if (!found) return false;
    stop();
    onHost(found);
    return true;
  };

  // A load, or a page restored from the back-forward cache, checks without spending a timed attempt.
  function onPageEvent() {
    if (searching) check();
  }

  const poll = () => {
    timer = undefined;
    if (!searching || check()) return;
    if (!hasWindow) {
      stop();
      onTimeout();
      return;
    }
    if (left > 0) {
      left -= 1;
      timer = setTimeout(poll, pollMs);
      return;
    }
    if (!timedOut) {
      timedOut = true;
      onTimeout();
    }
    if (searching) timer = setTimeout(poll, slowPollMs);
  };

  if (hasWindow) {
    window.addEventListener('load', onPageEvent);
    window.addEventListener('pageshow', onPageEvent);
  }
  poll();
  return stop;
}
