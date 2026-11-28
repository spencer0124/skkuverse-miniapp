import { CALLABLE_NAME_MAX_LENGTH, longCallables } from '../manifest/callable';
import {
  findMethod,
  FUNCTION_NAME_PATTERN,
  ID_PATTERN,
  PLACEMENT_PATTERN,
  ZERO_VIEWPORT,
  type Capability,
  type ErrorCode,
  type Presentation,
  type RequestMethod,
  type RequestParams,
  type RequestResults,
  type Viewport,
} from '../protocol';

/** Where a page's server side lives, as the manifest says it. */
export type FakeBackend =
  | { readonly kind: 'none' }
  | { readonly kind: 'firebase'; readonly functions: readonly string[] }
  | { readonly kind: 'pages' }
  | { readonly kind: 'http'; readonly origins: readonly string[] };

/**
 * The fields of a v3 manifest the host reads. A manifest `parseManifest` returned fits, and so does an object with
 * only these fields. Every field has a default: a game page that declares no capability and has no backend.
 */
export interface FakeManifest {
  /** The miniapp id, which names its callables: `callableName(id, fn)`. Defaults to `fake-host`. */
  readonly id?: string;
  /** Which bar the host draws over the page. It grants nothing. */
  readonly presentation?: Presentation;
  /** What the page declares. The host grants each one it supports. `backend` goes with `backend.kind` `firebase` and with nothing else, as the manifest requires. */
  readonly capabilities?: readonly Capability[];
  /** For `firebase`, `functions` is what a `backend.call` may name: any other name is refused `not_declared`. */
  readonly backend?: FakeBackend;
}

/** What a handler is told about the page it answers for. */
export interface HandlerContext {
  /** The manifest's `id`. */
  readonly id: string;
}

/**
 * How the host answers a request: it gets the request's params, as the method's guard rebuilt them, and returns the
 * response's `result`, which may be async. Throw a `CallableError` to fail a `backend.call` the way a callable that
 * throws does. Any other error is answered `internal`.
 *
 * A request with no handler is answered `null` for `backend.call`, and `{ granted: false, reason: 'unavailable' }` for
 * `ads.showRewarded`: a host with no ad to show. `ads.showRewarded` runs when an ad starts showing, once for each one
 * the host takes, and not for one the page cancelled before then. Return `{ granted: true, rewardId }` with a new
 * `rewardId` for each grant.
 */
export type FakeHandlers = {
  readonly [M in RequestMethod]?: (params: RequestParams[M], context: HandlerContext) => RequestResults[M] | Promise<RequestResults[M]>;
};

/**
 * Thrown by a `backend.call` handler to fail the call. The page's `Backend.call` rejects with a `MiniappError` whose
 * `code` is `backend` and whose `data.code` is `code`, as the app reports a callable's own error code, such as
 * Firebase's `permission-denied`.
 */
export class CallableError extends Error {
  readonly code: string;
  constructor(code: string, message = code) {
    super(message);
    this.name = 'CallableError';
    this.code = code;
  }
}

/**
 * What the host does to one request method, keyed by method name. It changes only the method it names. The host acks
 * every request it accepts, before anything else it does to it.
 *
 * - An `ErrorCode`: answers at once with that error. `unsupported`, `not_declared`, `invalid_params`, `busy` and
 *   `rate_limited` are refusals, which the host says instead of starting the work, so they carry no ack.
 *   `ads.showRewarded` paces ads with the decline reason `rate_limited`, so naming it there with that code throws.
 * - `'timeout'`: acks, then never answers, so the page's own timeout fires, counted from the ack. `ads.showRewarded` has
 *   none, so a page waits on it until its `signal` aborts.
 * - `'dropped'`: never takes the request, so it sends no ack and no answer, and the page's ack window ends.
 * - `{ slowMs }`: acks, then answers after that many milliseconds, or never for `Infinity`. The answer is the
 *   request's handler result. An ad starts showing after the delay, so a cancel before then drops it.
 * - `{ lateMs }`: takes the request that many milliseconds after it arrives, as a host whose queue is busy does, and
 *   then acks and answers as it would at once. A request the page cancelled before then is dropped untouched.
 */
export type FakeFailure = ErrorCode | 'dropped' | { readonly slowMs: number } | { readonly lateMs: number };

/** A failure for each request method it names. Only a request method can be named. */
export type FakeFailures = { readonly [M in RequestMethod]?: FakeFailure };

/** What a page sees for each kind of failure, one line each. */
export const FAILURE_NOTES = {
  code: 'The request rejects at once with a `MiniappError` whose `code` is the failure. The host acks it first, except for a refusal (`unsupported`, `not_declared`, `invalid_params`, `busy` and `rate_limited`). `timeout` is the exception, below. `ads.showRewarded` paces ads with a `rate_limited` decline and never the error code, so naming it there throws.',
  timeout: "The host acks the request and never answers, so it rejects with `timeout` after its own `timeoutMs`, the method's by default, counted from the ack. `ads.showRewarded` has no timeout, so its page waits until its `signal` aborts.",
  dropped: 'The host never takes the request: no ack and no answer. It rejects with `internal` after `ACK_TIMEOUT_MS`, whatever its own `timeoutMs`.',
  slowMs: "The host acks the request, then answers after the given milliseconds with the request's handler result. An ad starts showing after the delay, so a cancel before then drops it.",
  lateMs: 'The host takes the request after the given milliseconds: no ack until then. If the page gave up first and cancelled, the host drops the request and does nothing for it.',
} as const;

/**
 * The one shape a fake host is built from.
 *
 * A capability is `granted` when the manifest declares it and the host supports it, `unsupported` when it declares it
 * and `unsupported` names it, and `not_declared` otherwise. A request for a method the host does not grant is answered
 * with that state as its error code, and a notification for one is dropped: it is logged, and nothing follows from it.
 * Handlers and failures never grant a capability: a page that did not declare `backend` meets `not_declared` whatever
 * `handlers['backend.call']` does.
 *
 * Like the app, the host holds every event until the page sends `app.ready` and delivers them then, in order, so an
 * early `app.back` is not lost.
 *
 * A request the host accepts gets an ack before its answer: it parsed, the page is granted the method and the guard
 * passed its params. A refusal gets its error response and no ack.
 *
 * A request the page cancels is dropped: the host answers nothing for it, and starts nothing for it. This holds for a
 * request still on its way (`{ lateMs }`) and for an ad that has not started showing (`{ slowMs }`). An ad that has
 * started is kept: its grant is recorded in `grants` though the page, which stopped waiting, hears nothing.
 */
export interface FakeHostOptions {
  manifest?: FakeManifest;
  /** How the host answers each request method. */
  handlers?: FakeHandlers;
  /** What the host does to the request methods it names, instead of answering them. */
  failures?: FakeFailures;
  /** Declared capabilities this host cannot serve, which a page meets as `unsupported`. */
  unsupported?: readonly Capability[];
  viewport?: Viewport;
  /**
   * Milliseconds before `install()` takes effect: the page boots first and the host appears later, as Android injects
   * it after a slow load. `Infinity` is a host that never appears, as in a plain browser. A delay is `Infinity` or 0 to
   * 2147483647 ms, and `createFakeHost` throws a `RangeError` for any other value.
   */
  hostDelayMs?: number;
  /**
   * The placements the host has an ad loaded for when the page is ready, and those it has not, for a page that
   * declares `ads.rewarded`. The host sends each as `ads.availability`, held until `app.ready` like any event. Later
   * changes go through `send('ads.availability', …)`. For a placement named `true`, the host also sends
   * `available: false` as its ad starts showing, and `true` once the ad ended, as the app does when the next one has
   * loaded. After an ad that ended `no_fill` it sends no `true`, because none was ready. A placement named `false`, or
   * not named, gets no event from an ad.
   */
  adsAvailable?: Readonly<Record<string, boolean>>;
}

/** Everything `createFakeHost` reads from its options, with each default applied and each rule checked. */
export interface ResolvedOptions {
  id: string;
  presentation: Presentation;
  declared: readonly Capability[];
  unsupported: readonly Capability[];
  /** The callables the manifest lists, or undefined for a manifest with none. */
  functions: ReadonlySet<string> | undefined;
  viewport: Viewport;
  hostDelayMs: number;
}

/** The id a manifest that names none gets. */
const DEFAULT_ID = 'fake-host';

/** The longest delay `setTimeout` honours; a larger one fires at once. */
const MAX_DELAY_MS = 2 ** 31 - 1;

/** A delay is `Infinity` (never) or a whole span `setTimeout` can keep. Anything else would fire at once, so it throws. */
function checkDelay(field: string, value: number | undefined): void {
  if (value === undefined || value === Infinity) return;
  if (!Number.isFinite(value) || value < 0 || value > MAX_DELAY_MS) {
    throw new RangeError(`${field} must be Infinity or between 0 and ${MAX_DELAY_MS} ms, got ${value}`);
  }
}

/** Throws unless every key names a request method, so a typo or a notification cannot pass for a scripted host. */
function checkRequestMethods(field: string, named: object): void {
  for (const method of Object.keys(named)) {
    if (findMethod(method)?.kind !== 'request') {
      throw new Error(`${method} is not a request method, so ${field} cannot name it. Request methods are listed in METHODS.`);
    }
  }
}

/** Throws for a failure that names no request method, an unkeepable delay, or a pace `ads.showRewarded` never answers with an error. */
export function checkFailures(failures: FakeFailures): void {
  checkRequestMethods('failures', failures);
  for (const [method, failure] of Object.entries(failures)) {
    if (method === 'ads.showRewarded' && failure === 'rate_limited') {
      throw new Error(`ads.showRewarded paces ads with the decline reason rate_limited, never the error code. Script \`{ granted: false, reason: 'rate_limited' }\` in handlers['ads.showRewarded'] instead.`);
    }
    if (typeof failure === 'object') {
      if ('slowMs' in failure) checkDelay('slowMs', failure.slowMs);
      else checkDelay('lateMs', failure.lateMs);
    }
  }
}

/**
 * The rules of the manifest parser that the host depends on: `backend` goes with `backend.kind` `firebase` and with
 * nothing else, each function name has the shape a page may pass to `backend.call`, and each callable name fits a Cloud
 * Functions name.
 */
function checkBackend(id: string, declared: readonly Capability[], backend: FakeBackend): void {
  const wants = declared.includes('backend');
  if (backend.kind === 'firebase' && !wants) throw new Error('manifest.capabilities must include "backend" when manifest.backend.kind is "firebase"');
  if (backend.kind !== 'firebase' && wants) throw new Error(`manifest.capabilities names "backend", which needs manifest.backend.kind "firebase", and the kind is "${backend.kind}"`);
  if (backend.kind !== 'firebase') return;
  for (const fn of backend.functions) {
    if (!FUNCTION_NAME_PATTERN.test(fn)) throw new Error(`manifest.backend.functions names "${fn}", which must match ${FUNCTION_NAME_PATTERN.source}`);
  }
  for (const { name } of longCallables(id, backend.functions)) {
    throw new Error(`manifest.backend.functions makes the callable "${name}", ${name.length} characters, and a Cloud Functions name has at most ${CALLABLE_NAME_MAX_LENGTH}`);
  }
}

/** Apply the defaults and check what the types cannot: a JS caller, a delay, a placement, a manifest the host cannot serve. */
export function resolveOptions(options: FakeHostOptions): ResolvedOptions {
  const manifest = options.manifest ?? {};
  const id = manifest.id ?? DEFAULT_ID;
  if (!ID_PATTERN.test(id)) throw new Error(`manifest.id "${id}" must match ${ID_PATTERN.source}`);
  const declared = manifest.capabilities ?? [];
  const backend = manifest.backend ?? { kind: 'none' };
  checkBackend(id, declared, backend);
  checkRequestMethods('handlers', options.handlers ?? {});
  checkFailures(options.failures ?? {});
  checkDelay('hostDelayMs', options.hostDelayMs);
  for (const placement of Object.keys(options.adsAvailable ?? {})) {
    if (!PLACEMENT_PATTERN.test(placement)) throw new Error(`adsAvailable names "${placement}", which is no placement: it must match ${PLACEMENT_PATTERN.source}`);
  }
  return {
    id,
    presentation: manifest.presentation ?? 'game',
    declared,
    unsupported: options.unsupported ?? [],
    functions: backend.kind === 'firebase' ? new Set(backend.functions) : undefined,
    viewport: options.viewport ?? ZERO_VIEWPORT,
    hostDelayMs: options.hostDelayMs ?? 0,
  };
}
