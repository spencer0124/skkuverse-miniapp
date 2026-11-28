import { CAPABILITIES, type Capability, type ErrorCode, type GameInit, type Presentation, type Viewport } from '../protocol';

/**
 * A partial host state: what `createFakeHost` takes from a named preset. A field
 * the preset leaves out keeps `createFakeHost`'s own default, and a field the
 * caller passes beside the preset wins over it. A delay is `Infinity` or 0 to 2147483647 ms;
 * `createFakeHost` throws a `RangeError` for any other value.
 */
export interface HostPreset {
  /** How the host presents the page. A `game` host also serves the game methods. */
  presentation?: Presentation;
  /** What the page's manifest declares. The host grants each one it supports. */
  capabilities?: readonly Capability[];
  /** Declared capabilities this host cannot serve, which a page meets as `unsupported`. */
  unsupported?: readonly Capability[];
  viewport?: Viewport;
  /** What the host answers `game.ready` with, or `false` to leave `init()` to the test. */
  init?: Partial<GameInit> | false;
  /**
   * Milliseconds before `install()` takes effect: the page boots first and the
   * host appears later. `Infinity` is a host that never appears.
   */
  hostDelayMs?: number;
  /** Milliseconds the host waits before it answers `game.ready` with `game.init`. `Infinity` is never. */
  initDelayMs?: number;
}

/**
 * What a host does to one request method, keyed by method name. It changes only
 * the method it names.
 *
 * - An `ErrorCode`: answers at once with that error.
 * - `'timeout'`: never answers, so the page's own timeout fires.
 * - `{ slowMs }`: answers `null` after that many milliseconds, or never for `Infinity`.
 */
export type FailureMode = ErrorCode | { slowMs: number };

export type FailureModes = Readonly<Record<string, FailureMode>>;

/** What a page sees for each failure mode, one line each. */
export const FAILURE_MODE_NOTES = {
  code: 'The request rejects at once with a `MiniappError` whose `code` is the mode. `timeout` is the exception, below.',
  timeout: "The host never answers, so the request rejects with `timeout` after its own `timeoutMs`, the method's by default.",
  slowMs: 'The host answers with a `null` result after the given milliseconds.',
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

/** Longer than `bootGame`'s `HOST_WAIT_MS` (10 s), so a game page gives up on the host before it appears. */
const LATE_HOST_MS = 15_000;
const SLOW_INIT_MS = 2_000;

/** A preset and the sentence the docs give it. */
export interface HostPresetEntry extends HostPreset {
  note: string;
}

/**
 * The fixed presets. A preset presents the page as a game unless it says
 * otherwise, and the host serves the game methods to a game alone. Pass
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
    note: `The host appears ${LATE_HOST_MS} ms after \`install()\`, later than a game page waits before it calls \`onNoHost\`.`,
    presentation: 'game',
    capabilities: CAPABILITIES,
    viewport: IPHONE_VIEWPORT,
    hostDelayMs: LATE_HOST_MS,
  },
  'slow-init': {
    note: `The host answers \`game.ready\` with \`game.init\` ${SLOW_INIT_MS} ms late.`,
    presentation: 'game',
    capabilities: CAPABILITIES,
    viewport: IPHONE_VIEWPORT,
    initDelayMs: SLOW_INIT_MS,
  },
} as const satisfies Record<string, HostPresetEntry>;

export type HostPresetName = keyof typeof HOST_PRESETS;

/** The preset a name stands for. Throws for a name no preset has, so a typo cannot leave a test on the default host. */
export function resolvePreset(name: HostPresetName): HostPreset {
  if (Object.prototype.hasOwnProperty.call(HOST_PRESETS, name)) return HOST_PRESETS[name];
  throw new Error(`unknown host preset "${name}". Known presets: ${Object.keys(HOST_PRESETS).join(', ')}`);
}
