import { CAPABILITIES, type Capability, type ErrorCode, type Presentation, type Viewport } from '../protocol';

/**
 * A partial host state: what `createFakeHost` takes from a named preset. A field
 * the preset leaves out keeps `createFakeHost`'s own default, and a field the
 * caller passes beside the preset wins over it. A delay is `Infinity` or 0 to 2147483647 ms;
 * `createFakeHost` throws a `RangeError` for any other value.
 */
export interface HostPreset {
  /** Which bar the host draws over the page. It grants nothing. */
  presentation?: Presentation;
  /** What the page's manifest declares. The host grants each one it supports. */
  capabilities?: readonly Capability[];
  /** Declared capabilities this host cannot serve, which a page meets as `unsupported`. */
  unsupported?: readonly Capability[];
  viewport?: Viewport;
  /**
   * Milliseconds before `install()` takes effect: the page boots first and the
   * host appears later. `Infinity` is a host that never appears.
   */
  hostDelayMs?: number;
}

/**
 * What a host does to one request method, keyed by method name. It changes only
 * the method it names. The host acks every request it accepts, before anything else it does to it.
 *
 * - An `ErrorCode`: answers at once with that error. `unsupported`, `not_declared`, `invalid_params`, `busy` and
 *   `rate_limited` are refusals, which the host says instead of starting the work, so they carry no ack.
 *   `ads.showRewarded` paces ads with the decline reason `rate_limited`, so naming it there with that code throws.
 * - `'timeout'`: acks, then never answers, so the page's own timeout fires, counted from the ack. `ads.showRewarded` has
 *   none, so a page waits on it until its `signal` aborts.
 * - `'dropped'`: never takes the request, so it sends no ack and no answer, and the page's ack window ends.
 * - `{ slowMs }`: acks, then answers after that many milliseconds, or never for `Infinity`. The answer is what the
 *   request's handler gives (`backend` and `ads` on `createFakeHost`), `null` for `backend.call` with none, and a
 *   decline for `ads.showRewarded` with none. An ad starts showing after the delay, so a cancel before then drops it.
 * - `{ lateMs }`: takes the request that many milliseconds after it arrives, as a host whose queue is busy does, and
 *   then acks and answers as it would at once. A request the page cancelled before then is dropped untouched.
 */
export type FailureMode = ErrorCode | 'dropped' | { slowMs: number } | { lateMs: number };

export type FailureModes = Readonly<Record<string, FailureMode>>;

/** What a page sees for each failure mode, one line each. */
export const FAILURE_MODE_NOTES = {
  code: 'The request rejects at once with a `MiniappError` whose `code` is the mode. The host acks it first, except for a refusal (`unsupported`, `not_declared`, `invalid_params`, `busy` and `rate_limited`). `timeout` is the exception, below. `ads.showRewarded` paces ads with a `rate_limited` decline and never the error code, so naming it there throws.',
  timeout: "The host acks the request and never answers, so it rejects with `timeout` after its own `timeoutMs`, the method's by default, counted from the ack. `ads.showRewarded` has no timeout, so its page waits until its `signal` aborts.",
  dropped: 'The host never takes the request: no ack and no answer. It rejects with `internal` after `ACK_TIMEOUT_MS`, whatever its own `timeoutMs`.',
  slowMs: "The host acks the request, then answers after the given milliseconds with the request's handler result, which is `null` for `backend.call` with no `backend` option and a decline for `ads.showRewarded` with no script. An ad starts showing after the delay, so a cancel before then drops it.",
  lateMs: 'The host takes the request after the given milliseconds: no ack until then. If the page gave up first and cancelled, the host drops the request and does nothing for it.',
} as const;

/**
 * The iPhone overlay layout of the app's shell: 47 px of status bar plus a 44 px
 * header on top (inset 91 px), and a 34 px home indicator at the bottom. Measured
 * on the playground prototype, which draws the same overlay header.
 */
export const IPHONE_VIEWPORT: Viewport = {
  safeArea: { top: 47, bottom: 34, left: 0, right: 0 },
  contentSafeArea: { top: 44, bottom: 0, left: 0, right: 0 },
  chrome: 'glass',
};

/** Longer than `HOST_WAIT_MS` (10 s), so `App.ready()` gives up on the host before it appears. */
const LATE_HOST_MS = 15_000;

/** A preset and the sentence the docs give it. */
export interface HostPresetEntry extends HostPreset {
  note: string;
}

/**
 * The fixed presets. A preset presents the page as a game unless it says
 * otherwise, which changes only the bar the host draws. Pass
 * `presentation: 'shell'` beside a preset to test a page the app's shell hosts.
 */
export const HOST_PRESETS = {
  granted: {
    note: 'Presents the page as a game and declares every capability, on the iPhone viewport.',
    presentation: 'game',
    capabilities: CAPABILITIES,
    viewport: IPHONE_VIEWPORT,
  },
  'nothing-granted': {
    note: 'The host is there and the page declares no capability, so every SDK call takes its fallback.',
    presentation: 'shell',
    capabilities: [],
    viewport: IPHONE_VIEWPORT,
  },
  'no-host': {
    note: 'No host ever appears: `install()` does nothing, as in a plain browser.',
    capabilities: [],
    hostDelayMs: Infinity,
  },
  'late-host': {
    note: `The host appears ${LATE_HOST_MS} ms after \`install()\`, later than \`App.ready()\` waits before it rejects with \`unsupported\`.`,
    presentation: 'game',
    capabilities: CAPABILITIES,
    viewport: IPHONE_VIEWPORT,
    hostDelayMs: LATE_HOST_MS,
  },
} as const satisfies Record<string, HostPresetEntry>;

export type HostPresetName = keyof typeof HOST_PRESETS;

/** The preset a name stands for. Throws for a name no preset has, so a typo cannot leave a test on the default host. */
export function resolvePreset(name: HostPresetName): HostPreset {
  if (Object.prototype.hasOwnProperty.call(HOST_PRESETS, name)) return HOST_PRESETS[name];
  throw new Error(`unknown host preset "${name}". Known presets: ${Object.keys(HOST_PRESETS).join(', ')}`);
}
