import {
  capabilityState,
  findMethod,
  grantState,
  parseMessage,
  resolveCapabilities,
  CAPABILITIES,
  type Capability,
  type ErrorCode,
  type HostEvent,
  type HostEvents,
  type PageGrants,
  type PageMessage,
  type ProtocolError,
  type RequestMethod,
  type RequestResults,
  type Response,
  type RewardOutcome,
  type Viewport,
} from '../protocol';
import { installHostGlobal, type HostDocument, type HostWindow } from './host-global';
import { CallableError, checkFailures, resolveOptions, type FakeFailure, type FakeFailures, type FakeHostOptions, type HandlerContext } from './options';

/**
 * One message in either direction, in the order they happened, with the JSON that crossed. The host's answer to a
 * request is logged as the event `response`, with the response as its data.
 */
export type ContractEntry =
  | { from: 'page'; raw: string; message: PageMessage | null }
  | { from: 'host'; event: string; data: unknown; raw: string };

export interface FakeHost {
  /**
   * Become the host: define `window.ReactNativeWebView`, which records what the page posts, and `window.skkuverse`
   * with the viewport's CSS variables, as the app's `hostBootstrapScript` does. It makes the same definitions by a
   * call instead of running that script, so the host also runs under a CSP with no `unsafe-eval`. Call it before or
   * after the page boots: after is the late host the page must wait for. With a `hostDelayMs`, the host appears that
   * long after this call, and with `Infinity` it never does.
   */
  install(): void;
  readonly installed: boolean;
  /** Everything sent both ways, in order, each with the JSON that crossed: what the contract assertions read. */
  readonly log: readonly ContractEntry[];
  /** What the page posted, parsed (`null` for a message that does not parse). */
  readonly messages: readonly (PageMessage | null)[];
  /** The method of each page message, `'cancel'` for a cancellation and `'?'` for one that does not parse. */
  methods(): string[];
  /** A CSS variable as the host set it on `<html>`, such as `--sv-inset-top`. */
  cssVar(name: string): string | undefined;
  /** Called for each page message as it arrives. Returns the unsubscribe function. */
  onMessage(callback: (message: PageMessage | null, raw: string) => void): () => void;
  /**
   * Deliver an event, the way the app does, as the JSON `window.skkuverse.receive` takes, or hold it until the page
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
   * Change what the host does to request methods, on top of `failures`. The newest override of a method wins. With
   * `once`, an override answers the next request to its method only.
   */
  fail(failures: FakeFailures, options?: { once?: boolean }): void;
  /** Drop every `fail()` override. What `failures` named at creation stays. */
  resetFailures(): void;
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

/** A `<html>` that only records its CSS variables, for a scope with no DOM. */
function recordingDocument(css: Map<string, string>): HostDocument {
  return {
    documentElement: {
      style: {
        setProperty: (name: string, value: string) => void css.set(name, value),
        getPropertyValue: (name: string) => css.get(name) ?? '',
      },
      setAttribute: () => {},
    },
  };
}

/** The error codes a host answers with and no ack, because it refuses the request instead of starting the work. */
const REFUSALS: readonly ErrorCode[] = ['unsupported', 'not_declared', 'invalid_params', 'busy', 'rate_limited'];

/** What the host answers, before the id that ties it to a request. */
type Answer = { ok: true; result: unknown } | { ok: false; error: ProtocolError };

/** How an ad ends on a host with nothing scripted: there is no ad to show. */
const DECLINED: RewardOutcome = { granted: false, reason: 'unavailable' };

/** What a request with no handler is answered. */
const UNSCRIPTED: RequestResults = { 'backend.call': null, 'ads.showRewarded': DECLINED };

/** Whether an ad ended because none was ready, so none is ready for the next ask either. */
const endedNoFill = (answer: Answer) => answer.ok && (answer.result as { reason?: string }).reason === 'no_fill';

/** The first message's method, for a log line: a cancellation has none. */
function methodOf(message: PageMessage | null): string {
  if (message === null) return '?';
  return 'cancel' in message ? 'cancel' : message.method;
}

/**
 * A stand-in for the app's host, for SDK and contract tests. It uses the scope's `window` (a browser, jsdom, or a
 * test's own stub) and its `document`, or a recording one where the scope has none.
 *
 * It talks the app's wire: the page posts a JSON string to `window.ReactNativeWebView.postMessage`, the host parses it
 * with the app's `parseMessage`, and every answer, ack and event reaches the page as the JSON that
 * `window.skkuverse.receive` takes, which `hostDeliverScript` would deliver. Tests therefore cover the envelope, not
 * internal calls.
 */
export function createFakeHost(options: FakeHostOptions = {}): FakeHost {
  const config = resolveOptions(options);
  const { presentation, viewport, hostDelayMs } = config;
  const context: HandlerContext = { id: config.id };
  const baseFailures = new Map<string, FakeFailure>(Object.entries(options.failures ?? {}));
  const overrides = new Map<string, { failure: FakeFailure; once: boolean }[]>();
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
  let doc: HostDocument | null = null;

  const scope = () => {
    const win = (globalThis as { window?: HostWindow }).window;
    if (!win) throw new Error('createFakeHost needs a window: run it in a browser, jsdom or a stubbed scope');
    return win;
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

  /** Hand the page one message, as the JSON `receive` takes, and log it with that JSON. */
  const send = (logged: string, data: unknown, wire: unknown) => {
    const win = scope();
    if (!installed || !win.skkuverse) throw new Error(`${logged} sent before the fake host was installed`);
    const raw = JSON.stringify(wire);
    log.push({ from: 'host', event: logged, data, raw });
    win.skkuverse.receive(raw);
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

  /** The failure that applies to the next request for `method`, consuming a `once` override. */
  const take = (method: string): FakeFailure | undefined => {
    const stack = overrides.get(method);
    const top = stack?.at(-1);
    if (stack && top) {
      if (top.once) stack.pop();
      return top.failure;
    }
    return baseFailures.get(method);
  };

  const refuse = (id: string, code: ErrorCode, message: string) =>
    after(0, () => respond({ id, ok: false, error: { code, message } }));

  /**
   * What the host's handler for `method` gives the page. A handler that throws or rejects is answered, never left to
   * the page's timeout: `backend` for a `CallableError`, and `internal` for anything else.
   */
  const perform = async (method: RequestMethod, params: Record<string, unknown>): Promise<Answer> => {
    try {
      const handler = options.handlers?.[method] as ((params: unknown, context: HandlerContext) => unknown) | undefined;
      const result = handler ? await handler(params, context) : UNSCRIPTED[method];
      if (method === 'ads.showRewarded' && (result as RewardOutcome).granted) {
        grants.push({ placement: params.placement as string, rewardId: (result as { rewardId: string }).rewardId });
      }
      return { ok: true, result };
    } catch (error) {
      if (error instanceof CallableError) {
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
    const failure = take(method);
    if (failure === 'dropped') return;
    const works = failure === undefined || typeof failure === 'object';
    if (works && entry.name === 'backend.call' && config.functions && !config.functions.has(params.fn as string)) {
      return refuse(id, 'not_declared', `${params.fn as string} is not in the manifest's backend.functions`);
    }
    const born = epoch;
    const slowMs = typeof failure === 'object' && 'slowMs' in failure ? failure.slowMs : 0;
    const lateMs = typeof failure === 'object' && 'lateMs' in failure ? failure.lateMs : 0;
    const showsAd = entry.name === 'ads.showRewarded' && works;
    const begin = () => {
      // The channel keeps order, so a cancel can only beat a request the host has not got to yet: one it took late.
      if (lateMs > 0 && cancelled.has(id)) return;
      if (showsAd && ad) return refuse(id, 'busy', 'an ad is already showing');
      if (typeof failure !== 'string' || !REFUSALS.includes(failure)) acknowledge(id);
      if (failure === 'timeout') return;
      if (typeof failure === 'string') return refuse(id, failure, `${method} was answered ${failure} by the fake host`);
      if (showsAd) ad = { id, started: false };
      after(slowMs, () => {
        // An ad that has not started showing is dropped and frees its slot. One that has is kept and its grant recorded.
        if (showsAd && cancelled.has(id)) {
          if (ad?.id === id) ad = undefined;
          return;
        }
        if (ad?.id === id) ad.started = true;
        const placement = params.placement as string;
        const loaded = showsAd && options.adsAvailable?.[placement] === true;
        if (loaded) deliver('ads.availability', { placement, available: false });
        void perform(entry.name, params).then((outcome) => {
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
    const supported = CAPABILITIES.filter((capability) => !config.unsupported.includes(capability));
    page = { capabilities: resolveCapabilities(config.declared, supported) };
    doc = (globalThis as { document?: HostDocument }).document ?? recordingDocument(css);
    (win as { ReactNativeWebView?: unknown }).ReactNativeWebView = {
      postMessage: (raw: unknown) => record(String(raw)),
    };
    installHostGlobal(win, doc, { presentation, capabilities: page.capabilities, viewport });
    installed = true;
    if (capabilityState(page.capabilities, 'ads.rewarded') === 'granted') {
      for (const [placement, available] of Object.entries(options.adsAvailable ?? {})) deliver('ads.availability', { placement, available });
    }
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
      const value = doc?.documentElement?.style.getPropertyValue(name);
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
    fail(failures, { once = false } = {}) {
      checkFailures(failures);
      for (const [method, failure] of Object.entries(failures)) {
        const stack = overrides.get(method) ?? [];
        stack.push({ failure, once });
        overrides.set(method, stack);
      }
    },
    resetFailures() {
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
