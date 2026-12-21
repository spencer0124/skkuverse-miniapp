import type { HostGlobal } from './protocol/host';

const HOST_POLL_MS = 50;
/**
 * Android can run the host's first bootstrap on a document it then replaces, and the app injects it again once
 * loading ends, which a slow network makes late. 10 s covers that and still bounds a plain browser's wait.
 */
export const HOST_WAIT_MS = 10_000;
const HOST_SLOW_POLL_MS = 1_000;

export interface HostWatchOptions {
  /** Defaults to `HOST_POLL_MS`. */
  pollMs?: number;
  /** Defaults to `HOST_WAIT_MS`. */
  waitMs?: number;
  /** Defaults to `HOST_SLOW_POLL_MS`. */
  slowPollMs?: number;
}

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

  const check = (): boolean => {
    const found = find();
    if (!found) return false;
    stop();
    onHost(found);
    return true;
  };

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
