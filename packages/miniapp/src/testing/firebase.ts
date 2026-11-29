import { callableName, type RequestParams } from '../protocol';
import { CallableError, type HandlerContext } from './options';

export interface FirebaseEmulatorOptions {
  /** The emulator's project id. A `demo-` id needs no login and no real project. */
  projectId: string;
  /** The region the functions are deployed to, such as `us-central1`. */
  region: string;
  /** Defaults to `127.0.0.1`. */
  host?: string;
  /** The Functions emulator's port. Defaults to 5001. */
  port?: number;
}

/**
 * The canonical error statuses a callable's error body names.
 * EVIDENCE: the callable protocol, https://firebase.google.com/docs/functions/callable-reference: the error
 * body is `{ "error": { "status", "message", "details" } }`, and a `status` that is unset or invalid is `INTERNAL`.
 */
const STATUSES: ReadonlySet<string> = new Set([
  'CANCELLED',
  'UNKNOWN',
  'INVALID_ARGUMENT',
  'DEADLINE_EXCEEDED',
  'NOT_FOUND',
  'ALREADY_EXISTS',
  'PERMISSION_DENIED',
  'RESOURCE_EXHAUSTED',
  'FAILED_PRECONDITION',
  'ABORTED',
  'OUT_OF_RANGE',
  'UNIMPLEMENTED',
  'INTERNAL',
  'UNAVAILABLE',
  'DATA_LOSS',
  'UNAUTHENTICATED',
]);

/** `PERMISSION_DENIED` as Firebase's client names it: `permission-denied`. */
// WHY: importing `protocol/params` here changes how the bundler splits the chunks every page shares, and adds four bytes to each page.
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const clientCode = (status: unknown): string => (typeof status === 'string' && STATUSES.has(status) ? status.toLowerCase().replaceAll('_', '-') : 'internal');

/**
 * A `backend.call` handler that calls the callables on a running Firebase Functions emulator, for
 * `createFakeHost({ handlers: { 'backend.call': firebaseEmulatorBackend({ projectId, region }) } })`. A page then runs
 * end to end in a browser with its backend, and no app.
 *
 * It POSTs `{ "data": … }` to `http://<host>:<port>/<projectId>/<region>/<callableName(id, fn)>`, with `id` the
 * manifest's, as the app's host does for a page. It resolves the response's `result`, and throws a `CallableError`
 * whose `code` is the error's status as Firebase's client names it (`permission-denied`), so the page's
 * `Backend.call` rejects with `backend` and that `data.code`. A transport failure is `unavailable`, and a response
 * that is not a callable's is `internal`. A browser reports a callable the emulator does not have as a failed fetch,
 * because the emulator's 404 carries no CORS headers, so it is `unavailable` there too.
 *
 * It uses `fetch` and the callable HTTP protocol, never the `firebase` package, so this entry adds no dependency.
 */
export function firebaseEmulatorBackend(options: FirebaseEmulatorOptions): (params: RequestParams['backend.call'], context: HandlerContext) => Promise<unknown> {
  const { projectId, region, host = '127.0.0.1', port = 5001 } = options;
  return async ({ fn, data }, { id }) => {
    const name = callableName(id, fn);
    const url = `http://${host}:${port}/${encodeURIComponent(projectId)}/${encodeURIComponent(region)}/${name}`;
    let body: unknown;
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: data ?? null }) });
      body = await response.json();
    } catch (error) {
      if (error instanceof SyntaxError) throw new CallableError('internal', `${name} answered something that is not JSON`);
      throw new CallableError('unavailable', `${name} could not be reached at ${host}:${port}: ${error instanceof Error ? error.message : String(error)}. Is the emulator running, with a callable of that name?`);
    }
    if (isRecord(body) && isRecord(body.error)) {
      const { status, message } = body.error;
      throw new CallableError(clientCode(status), typeof message === 'string' ? message : clientCode(status));
    }
    if (isRecord(body) && 'result' in body) return body.result;
    throw new CallableError('internal', `${name} answered with neither a result nor an error`);
  };
}
