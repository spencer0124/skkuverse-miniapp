import {
  CAPABILITIES,
  findMethod,
  grantState,
  hostBootstrapScript,
  parseMessage,
  PLACEMENT_PATTERN,
  resolveCapabilities,
  ZERO_VIEWPORT,
  type Capability,
  type ErrorCode,
  type HostEvent,
  type HostEvents,
  type PageGrants,
  type PageMessage,
  type ProtocolError,
  type Response,
  type RewardOutcome,
  type Viewport,
} from '../protocol';
import { resolvePreset, type FailureMode, type FailureModes, type HostPreset, type HostPresetName } from './presets';

/**
 * One message in either direction, in the order they happened. The host's answer
 * to a request is logged as the event `response`, with the response as its data.
 */
export type ContractEntry =
  | { from: 'page'; raw: string; message: PageMessage | null }
  | { from: 'host'; event: string; data: unknown };

/**
 * Without a `preset`, the host presents the page as a game that declares no
 * capability, on `ZERO_VIEWPORT`. The presentation picks the host's bar and grants
 * nothing. A field passed here wins over the same field of the preset.
 *
 * A capability is `granted` when the page declares it and the host supports it,
 * `unsupported` when it declares it and `unsupported` names it, and
 * `not_declared` otherwise. A request for a method the host does not grant is
 * answered with that state as its error code, and a notification for one is
 * dropped: it is logged, and nothing follows from it.
 *
 * Like the app, the host holds every event until the page sends `app.ready`
 * and delivers them then, in order, so an early `app.back` is not lost.
 *
 * A request the host accepts gets an ack before its answer: it parsed, the page is granted the
 * method and the guard passed its params. A refusal gets its error response and no ack.
 *
 * A request the page cancels is dropped: the host answers nothing for it, and starts nothing for it. This holds for a
 * request still on its way (`{ lateMs }`) and for an ad that has not started showing (`{ slowMs }`). An ad that has
 * started is kept: its grant is recorded in `grants` though the page, which stopped waiting, hears nothing.
 */
export interface FakeHostOptions extends HostPreset {
  /** A named host state: `granted`, `nothing-granted`, `no-host` or `late-host`. */
  preset?: HostPresetName;
  /**
   * What the host does to the request methods it names. A named method joins the
   * host's grants: its capability is declared and supported, so the request meets
   * the mode and not the grant check.
   */
  failureModes?: FailureModes;
  /**
   * The manifest's `backend.functions`, each with the stub that stands in for its callable. Giving it declares and
   * grants `backend`. A `backend.call` for a name that is not a key is refused with `not_declared`. Without it, the
   * host lists no function and answers every `backend.call` with `null`.
   */
  backend?: Readonly<Record<string, CallableStub>>;
  /** What the host's ads do. Giving it declares and grants `ads.rewarded`. */
  ads?: FakeAds;
}

/**
 * What a callable receives, the `data` of the `backend.call`, and returns, which the page gets as the result. It may
 * be async. Throw a `CallableError` to fail the way a callable that throws does.
 */
export type CallableStub = (data: unknown) => unknown;

/**
 * Thrown by a `CallableStub` to fail the call. The page's `Backend.call` rejects with a `MiniappError` whose `code` is
 * `backend` and whose `data.code` is `code`, as the app reports a callable's own error code, such as Firebase's
 * `permission-denied`. Any other error a stub throws is answered `internal`.
 */
export class CallableError extends Error {
  readonly code: string;
  constructor(code: string, message = code) {
    super(message);
    this.name = 'CallableError';
    this.code = code;
  }
}

/** The host's ads, as a test scripts them. */
export interface FakeAds {
  /**
   * How an ad ends. Called when an ad starts showing, once for each `ads.showRewarded` the host takes, and not for
   * one the page cancelled before then. Return `{ granted: true, rewardId }` to grant, with a new `rewardId` for each
   * grant, or a decline. Without it, every ad is `{ granted: false, reason: 'unavailable' }`, a host with no ad to
   * show. A script that throws or rejects is answered `internal`.
   */
  showRewarded?(params: { placement: string }): RewardOutcome | Promise<RewardOutcome>;
  /**
   * The placements the host has an ad loaded for when the page is ready, and those it has not. It sends each as
   * `ads.availability`, held until `app.ready` like any event. Later changes go through `send('ads.availability', …)`.
   * For a placement named `true`, the host also sends `available: false` as its ad starts showing, and `true` once
   * the ad ended, as the app does when the next one has loaded. After an ad that ended `no_fill` it sends no `true`,
   * because none was ready. A placement named `false`, or not named, gets no event from an ad.
   */
  available?: Readonly<Record<string, boolean>>;
}

export interface FakeHost {
  /**
   * Become the host: define `window.ReactNativeWebView`, which records what
   * the page posts, and run the app's real `hostBootstrapScript`, which
   * defines `window.skkuverse` and the CSS variables. Call it before or after
   * the page boots: after is the late host the page must wait for. With a
   * `hostDelayMs`, the host appears that long after this call, and with
   * `Infinity` it never does.
   */
  install(): void;
  readonly installed: boolean;
  /** Everything sent both ways, in order: what the contract assertions read. */
  readonly log: readonly ContractEntry[];
  /** What the page posted, parsed (`null` for a message that does not parse). */
  readonly messages: readonly (PageMessage | null)[];
  /** The method of each page message, `'cancel'` for a cancellation and `'?'` for one that does not parse. */
  methods(): string[];
  /** A CSS variable as the bootstrap set it on `<html>`, such as `--sv-inset-top`. */
  cssVar(name: string): string | undefined;
  /** Called for each page message as it arrives. Returns the unsubscribe function. */
  onMessage(callback: (message: PageMessage | null, raw: string) => void): () => void;
  /**
   * Deliver an event, as `hostDeliverScript` would, or hold it until the page
   * sends `app.ready`, which is when the app delivers what it held.
   */
  send<E extends HostEvent>(event: E, data: HostEvents[E]): void;
  /** The player pressed Android's back button. True when the page intercepts it, so it hears `app.back`; false when the host did its default. */
  back(): boolean;
  /** The page was hidden or shown again. */
  visibility(visible: boolean): void;
  /** Change the viewport, as the app does on a rotation or a shell change. */
  setViewport(viewport: Viewport): void;
  /**
   * Change what the host does to request methods, on top of `failureModes`. The
   * newest override of a method wins. With `once`, an override answers the next
   * request to its method only. A method the host does not grant yet joins the
   * grants if the host is not installed, and throws if it is, because the
   * bootstrap froze them.
   */
  use(overrides: FailureModes, options?: { once?: boolean }): void;
  /** Drop every `use()` override. What `failureModes` named at creation stays. */
  resetHandlers(): void;
  /**
   * Every grant the host issued, in order. The host records a grant here before it answers `granted: true`, and keeps
   * it when the page cancelled after the ad started, so it is what a backend would check a `rewardId` against.
   */
  readonly grants: readonly { placement: string; rewardId: string }[];
  /**
   * Whether the ranking screen is open: the page opened it with `leaderboard.open`. While it is, the host has told the
   * page `app.visibility { visible: false }`.
   */
  readonly leaderboardOpen: boolean;
  /** The player closes the ranking and comes back: the page hears `app.visibility { visible: true }`. Does nothing when it is not open. */
  closeLeaderboard(): void;
  /** Cancel a delayed install and any answer still on its way. */
  dispose(): void;
  /** Let pending deliveries (the answer to a request) run. */
  flush(): Promise<void>;
}

interface HostReceiver {
  receive(json: string): void;
}

/** A `<html>` that only records its CSS variables, for a scope with no DOM. */
function recordingDocument(css: Map<string, string>) {
  return {
    documentElement: {
      style: {
        setProperty: (name: string, value: string) => css.set(name, value),
        getPropertyValue: (name: string) => css.get(name) ?? '',
      },
      setAttribute: () => {},
    },
  };
}

/** The longest delay `setTimeout` honours; a larger one fires at once. */
const MAX_DELAY_MS = 2 ** 31 - 1;

/** A delay is `Infinity` (never) or a whole span `setTimeout` can keep. Anything else would fire at once, so it throws. */
function checkDelay(field: string, value: number | undefined): void {
  if (value === undefined || value === Infinity) return;
  if (!Number.isFinite(value) || value < 0 || value > MAX_DELAY_MS) {
    throw new RangeError(`${field} must be Infinity or between 0 and ${MAX_DELAY_MS} ms, got ${value}`);
  }
}

function checkModes(modes: FailureModes): void {
  for (const [method, mode] of Object.entries(modes)) {
    if (findMethod(method)?.kind !== 'request') {
      throw new Error(`${method} is not a request method, so a failure mode cannot name it. Request methods are listed in METHODS.`);
    }
    if (method === 'ads.showRewarded' && mode === 'rate_limited') {
      throw new Error(`ads.showRewarded paces ads with the decline reason rate_limited, never the error code. Script \`{ granted: false, reason: 'rate_limited' }\` in ads.showRewarded instead.`);
    }
    if (typeof mode === 'object') {
      if ('slowMs' in mode) checkDelay('slowMs', mode.slowMs);
      else checkDelay('lateMs', mode.lateMs);
    }
  }
}

function checkAds(ads: FakeAds | undefined): void {
  for (const placement of Object.keys(ads?.available ?? {})) {
    if (!PLACEMENT_PATTERN.test(placement)) throw new Error(`ads.available names "${placement}", which is no placement: it must match ${PLACEMENT_PATTERN.source}`);
  }
}

/** The capability a request method needs, which a failure mode on it grants. */
function capabilityOf(method: string): Capability | undefined {
  const entry = findMethod(method);
  return entry === undefined || entry.grant === 'every-page' ? undefined : entry.grant;
}

/** The error codes a host answers with and no ack, because it refuses the request instead of starting the work. */
const REFUSALS: readonly ErrorCode[] = ['unsupported', 'not_declared', 'invalid_params', 'busy', 'rate_limited'];

/** What the host answers, before the id that ties it to a request. */
type Answer = { ok: true; result: unknown } | { ok: false; error: ProtocolError };

/** How an ad ends on a host with nothing scripted: there is no ad to show. */
const DECLINED: RewardOutcome = { granted: false, reason: 'unavailable' };

/** Whether an ad ended because none was ready, so none is ready for the next ask either. */
const endedNoFill = (answer: Answer) => answer.ok && (answer.result as { reason?: string }).reason === 'no_fill';

/** The first message's method, for a log line: a cancellation has none. */
function methodOf(message: PageMessage | null): string {
  if (message === null) return '?';
  return 'cancel' in message ? 'cancel' : message.method;
}

/**
 * A stand-in for the app's host, for SDK and contract tests. It uses
 * the scope's `window` (a browser, jsdom, or a test's own stub) and its
 * `document`, or a recording one where the scope has none.
 *
 * It runs the real bootstrap with `new Function`, so a page under a CSP that
 * forbids `unsafe-eval` cannot host it; run tests without the production
 * headers.
 */
export function createFakeHost(options: FakeHostOptions = {}): FakeHost {
  const preset = options.preset === undefined ? {} : resolvePreset(options.preset);
  const pick = <K extends keyof HostPreset>(key: K): HostPreset[K] => (options[key] !== undefined ? options[key] : preset[key]);
  const presentation = pick('presentation') ?? 'game';
  const declared = pick('capabilities') ?? [];
  const unsupported = pick('unsupported') ?? [];
  const viewport = pick('viewport') ?? ZERO_VIEWPORT;
  const hostDelayMs = pick('hostDelayMs') ?? 0;
  checkDelay('hostDelayMs', hostDelayMs);
  checkModes(options.failureModes ?? {});
  checkAds(options.ads);
  const baseModes = new Map<string, FailureMode>(Object.entries(options.failureModes ?? {}));
  const overrides = new Map<string, { mode: FailureMode; once: boolean }[]>();
  const log: ContractEntry[] = [];
  const listeners = new Set<(message: PageMessage | null, raw: string) => void>();
  const css = new Map<string, string>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  /** Request ids the page cancelled, including ones the host has not seen yet. */
  const cancelled = new Set<string>();
  const grants: { placement: string; rewardId: string }[] = [];
  /** The request whose ad holds the host: a concurrent show is refused `busy` until it ends. `started` is set once its ad shows. */
  let ad: { id: string; started: boolean } | undefined;
  let page: PageGrants = { capabilities: resolveCapabilities([], []) };
  /** Events the page may not hear yet: it has not sent `app.ready`. */
  const held: { event: string; data: unknown }[] = [];
  let pageReady = false;
  let intercepting = false;
  let rankingOpen = false;
  let installed = false;
  let installScheduled = false;
  let epoch = 0;
  let doc: { documentElement: { style: { getPropertyValue(name: string): string } } } | null = null;

  const scope = () => {
    const win = (globalThis as { window?: Window }).window;
    if (!win) throw new Error('createFakeHost needs a window: run it in a browser, jsdom or a stubbed scope');
    return win as Window & { skkuverse?: HostReceiver };
  };

  /** Run `fn` after `ms`, or on a microtask for 0, or never for `Infinity`. `dispose()` cancels it. */
  const after = (ms: number, fn: () => void) => {
    if (ms === Infinity) return;
    const born = epoch;
    if (ms <= 0) {
      queueMicrotask(() => {
        if (born === epoch) fn();
      });
      return;
    }
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  };

  const send = (logged: string, data: unknown, wire: unknown) => {
    const win = scope();
    if (!installed || !win.skkuverse) throw new Error(`${logged} sent before the fake host was installed`);
    log.push({ from: 'host', event: logged, data });
    win.skkuverse.receive(JSON.stringify(wire));
  };

  const deliver = (event: string, data: unknown) => {
    if (!installed) throw new Error(`${event} sent before the fake host was installed`);
    if (pageReady) send(event, data, { event, data });
    else held.push({ event, data });
  };

  /** The page said `app.ready`: the host delivers what it held, in order. */
  const release = () => {
    pageReady = true;
    for (const { event, data } of held.splice(0)) send(event, data, { event, data });
  };

  const respond = (response: Response) => send('response', response, response);

  const acknowledge = (id: string) => send('ack', { ack: { id } }, { ack: { id } });

  /** The mode that applies to the next request for `method`, consuming a `once` override. */
  const take = (method: string): FailureMode | undefined => {
    const stack = overrides.get(method);
    const top = stack?.at(-1);
    if (stack && top) {
      if (top.once) stack.pop();
      return top.mode;
    }
    return baseModes.get(method);
  };

  const refuse = (id: string, code: ErrorCode, message: string) =>
    after(0, () => respond({ id, ok: false, error: { code, message } }));

  /**
   * What the host's handler for `method` gives the page: a callable's result or failure, an ad's outcome, or `null`.
   * A handler that throws or rejects is answered, never left to the page's timeout: `backend` for a stub's
   * `CallableError`, and `internal` for anything else.
   */
  const perform = async (method: string, params: Record<string, unknown>): Promise<Answer> => {
    try {
      if (method === 'ads.showRewarded') {
        const placement = params.placement as string;
        const script = options.ads?.showRewarded;
        const outcome = script ? await script({ placement }) : DECLINED;
        if (outcome.granted) grants.push({ placement, rewardId: outcome.rewardId });
        return { ok: true, result: outcome };
      }
      if (method === 'backend.call' && options.backend !== undefined) {
        return { ok: true, result: await options.backend[params.fn as string]!(params.data) };
      }
      return { ok: true, result: null };
    } catch (error) {
      if (method === 'backend.call' && error instanceof CallableError) {
        return { ok: false, error: { code: 'backend', message: error.message, data: { code: error.code } } };
      }
      return { ok: false, error: { code: 'internal', message: error instanceof Error ? error.message : String(error) } };
    }
  };

  const answer = (id: string, method: string, params: Record<string, unknown> | null) => {
    const entry = findMethod(method);
    if (entry?.kind !== 'request') return refuse(id, 'unsupported', `${method} is not a request method`);
    const state = grantState(entry, page);
    if (state !== 'granted') return refuse(id, state, `${method} is ${state} for this page`);
    if (params === null) return refuse(id, 'invalid_params', `${method} got params its guard rejects`);
    const mode = take(method);
    if (mode === 'dropped') return;
    const works = mode === undefined || typeof mode === 'object';
    if (works && method === 'backend.call' && options.backend !== undefined && !Object.hasOwn(options.backend, params.fn as string)) {
      return refuse(id, 'not_declared', `${params.fn as string} is not in the manifest's backend.functions`);
    }
    const born = epoch;
    const slowMs = typeof mode === 'object' && 'slowMs' in mode ? mode.slowMs : 0;
    const lateMs = typeof mode === 'object' && 'lateMs' in mode ? mode.lateMs : 0;
    const showsAd = method === 'ads.showRewarded' && works;
    const begin = () => {
      // The channel keeps order, so a cancel can only beat a request the host has not got to yet: one it took late.
      if (lateMs > 0 && cancelled.has(id)) return;
      if (showsAd && ad) return refuse(id, 'busy', 'an ad is already showing');
      if (typeof mode !== 'string' || !REFUSALS.includes(mode)) acknowledge(id);
      if (mode === 'timeout') return;
      if (typeof mode === 'string') return refuse(id, mode, `${method} was answered ${mode} by the fake host`);
      if (showsAd) ad = { id, started: false };
      after(slowMs, () => {
        // An ad that has not started showing is dropped and frees its slot. One that has is kept and its grant recorded.
        if (showsAd && cancelled.has(id)) {
          if (ad?.id === id) ad = undefined;
          return;
        }
        if (ad?.id === id) ad.started = true;
        const placement = params.placement as string;
        const loaded = showsAd && options.ads?.available?.[placement] === true;
        if (loaded) deliver('ads.availability', { placement, available: false });
        void perform(method, params).then((outcome) => {
          if (ad?.id === id) ad = undefined;
          // The page stopped waiting for a cancelled request, so it hears nothing, whatever the ad granted.
          if (born === epoch && !cancelled.has(id)) respond({ id, ...outcome });
          if (loaded && born === epoch && !endedNoFill(outcome)) deliver('ads.availability', { placement, available: true });
        });
      });
    };
    after(lateMs, begin);
  };

  const record = (raw: string) => {
    const message = parseMessage(raw);
    log.push({ from: 'page', raw, message });
    for (const listener of listeners) listener(message, raw);
    if (message === null) return;
    if ('cancel' in message) {
      cancelled.add(message.cancel.id);
      if (ad?.id === message.cancel.id && !ad.started) ad = undefined;
      return;
    }
    if (message.id !== undefined) return answer(message.id, message.method, message.params);
    // A notification the page may not send is dropped: the host acts on nothing but a granted one.
    if (grantState(findMethod(message.method)!, page) !== 'granted') return;
    if (message.method === 'app.ready') release();
    if (message.method === 'app.interceptBack') intercepting = message.params.enabled;
    if (message.method === 'leaderboard.open' && !rankingOpen) {
      rankingOpen = true;
      deliver('app.visibility', { visible: false });
    }
  };

  const installNow = () => {
    const win = scope();
    const handled: Capability[] = [...(options.backend ? (['backend'] as const) : []), ...(options.ads ? (['ads.rewarded'] as const) : [])];
    const named = [...baseModes.keys(), ...overrides.keys()].flatMap((method) => capabilityOf(method) ?? []).concat(handled);
    const grantedCapabilities = [...declared, ...named];
    const supported = CAPABILITIES.filter((capability) => named.includes(capability) || !unsupported.includes(capability));
    page = { capabilities: resolveCapabilities(grantedCapabilities, supported) };
    const realDocument = (globalThis as { document?: unknown }).document;
    doc = (realDocument as typeof doc) ?? recordingDocument(css);
    (win as { ReactNativeWebView?: unknown }).ReactNativeWebView = {
      postMessage: (raw: unknown) => record(String(raw)),
    };
    new Function('window', 'document', hostBootstrapScript({ ...page, presentation, viewport }))(win, doc);
    installed = true;
    for (const [placement, available] of Object.entries(options.ads?.available ?? {})) deliver('ads.availability', { placement, available });
  };

  return {
    install() {
      if (installed || installScheduled) return;
      scope();
      if (hostDelayMs <= 0) return installNow();
      if (!Number.isFinite(hostDelayMs)) return;
      installScheduled = true;
      after(hostDelayMs, () => {
        installScheduled = false;
        installNow();
      });
    },
    get installed() {
      return installed;
    },
    get log() {
      return log;
    },
    get messages() {
      return log.flatMap((entry) => (entry.from === 'page' ? [entry.message] : []));
    },
    methods() {
      return log.flatMap((entry) => (entry.from === 'page' ? [methodOf(entry.message)] : []));
    },
    cssVar(name) {
      const value = doc?.documentElement.style.getPropertyValue(name);
      return value ? value : undefined;
    },
    onMessage(callback) {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
      };
    },
    send(event, data) {
      deliver(event, data);
    },
    back() {
      if (!intercepting) return false;
      deliver('app.back', {});
      return true;
    },
    visibility: (visible) => deliver('app.visibility', { visible }),
    setViewport(next) {
      deliver('viewport.changed', next);
    },
    use(overrides_, { once = false } = {}) {
      checkModes(overrides_);
      for (const method of Object.keys(overrides_)) {
        const entry = findMethod(method);
        if (installed && entry !== undefined && grantState(entry, page) !== 'granted') {
          throw new Error(
            `use(): ${method} is not granted, and the installed host's grants are frozen. Name it in failureModes, or call use() before install().`,
          );
        }
      }
      for (const [method, mode] of Object.entries(overrides_)) {
        const stack = overrides.get(method) ?? [];
        stack.push({ mode, once });
        overrides.set(method, stack);
      }
    },
    resetHandlers() {
      overrides.clear();
    },
    get grants() {
      return grants;
    },
    get leaderboardOpen() {
      return rankingOpen;
    },
    closeLeaderboard() {
      if (!rankingOpen) return;
      rankingOpen = false;
      deliver('app.visibility', { visible: true });
    },
    dispose() {
      epoch += 1;
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      held.length = 0;
      installScheduled = false;
      ad = undefined;
    },
    async flush() {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    },
  };
}
