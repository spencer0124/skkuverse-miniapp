import { isCallable, request } from '../transport';

export interface CallOptions {
  /** Abort to stop waiting: the call rejects with `cancelled` and the app is told. What the callable already did is not undone. */
  signal?: AbortSignal;
  /** How long to wait for the answer once the app has taken the call, in whole milliseconds. The method's own wait, longer than a callable client's default, when left out. */
  timeoutMs?: number;
}

/**
 * The page's own server functions, called through the app. The app makes the call and holds the credential, so the
 * page imports no Firebase SDK and has no token to leak. Needs the `backend` capability.
 */
export const Backend = {
  /** Whether the app calls backend functions for this page: true once `App.ready()` has resolved and the app grants `backend`. */
  isSupported: () => isCallable('backend.call'),

  /**
   * Call `fn`, one of the manifest's `backend.functions`, with `data`, and resolve with what the function returned.
   *
   * A refusal the function itself decides, such as a score it finds implausible, is a value it returns, so it
   * resolves here and the page reads it. The call rejects only when it could not complete: with `not_declared` when
   * the app does not list `fn`, with `backend` when the transport or the function failed (`data.code` is the
   * function's own error code), and with `timeout`, `cancelled` or `internal` as for any request.
   *
   * The result is `unknown`: it crosses from a server, so the page narrows it before it reads a field.
   */
  call(fn: string, data?: unknown, options: CallOptions = {}): Promise<unknown> {
    return request('backend.call', data === undefined ? { fn } : { fn, data }, options);
  },
};
