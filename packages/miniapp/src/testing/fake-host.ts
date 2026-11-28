import {
  CAPABILITIES,
  findMethod,
  grantState,
  hostBootstrapScript,
  parseMessage,
  resolveCapabilities,
  ZERO_VIEWPORT,
  type Capability,
  type ErrorCode,
  type GameHostEvent,
  type GameHostEvents,
  type GameInit,
  type PageGrants,
  type PageMessage,
  type Response,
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
 * capability, on `ZERO_VIEWPORT`, and answers `game.ready` with `game.init` on a
 * microtask, as the app's delivery is asynchronous. `init` defaults to a best of
 * 0 and sound on, and `false` leaves `init()` to the test. A field passed here
 * wins over the same field of the preset.
 *
 * A capability is `granted` when the page declares it and the host supports it,
 * `unsupported` when it declares it and `unsupported` names it, and
 * `not_declared` otherwise. A request for a method the host does not grant is
 * answered with that state as its error code.
 */
export interface FakeHostOptions extends HostPreset {
  /** A named host state: `granted`, `nothing-granted`, `no-host`, `late-host` or `slow-init`. */
  preset?: HostPresetName;
  /**
   * What the host does to the request methods it names. A named method joins the
   * host's grants: its capability is declared and supported, so the request meets
   * the mode and not the grant check.
   */
  failureModes?: FailureModes;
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
  /** Deliver a game event, as `hostDeliverScript` would. */
  send<E extends GameHostEvent>(event: E, data: GameHostEvents[E]): void;
  init(init?: Partial<GameInit>): void;
  pause(): void;
  resume(): void;
  sound(on: boolean): void;
  reset(): void;
  restart(): void;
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
  /** Cancel a delayed install, a delayed `game.init` and any answer still on its way. */
  dispose(): void;
  /** Let pending deliveries (the automatic `game.init`) run. */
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
    if (typeof mode === 'object') checkDelay('slowMs', mode.slowMs);
  }
}

/** The capability a request method needs, which a failure mode on it grants. */
function capabilityOf(method: string): Capability | undefined {
  const entry = findMethod(method);
  return entry === undefined || entry.grant === 'game' ? undefined : entry.grant;
}

/** The first message's method, for a log line: a cancellation has none. */
function methodOf(message: PageMessage | null): string {
  if (message === null) return '?';
  return 'cancel' in message ? 'cancel' : message.method;
}

/**
 * A stand-in for the app's game host, for SDK and contract tests. It uses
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
  const initOption = pick('init');
  const autoInit = initOption === false ? null : (initOption ?? {});
  const hostDelayMs = pick('hostDelayMs') ?? 0;
  const initDelayMs = pick('initDelayMs') ?? 0;
  checkDelay('hostDelayMs', hostDelayMs);
  checkDelay('initDelayMs', initDelayMs);
  checkModes(options.failureModes ?? {});
  const baseModes = new Map<string, FailureMode>(Object.entries(options.failureModes ?? {}));
  const overrides = new Map<string, { mode: FailureMode; once: boolean }[]>();
  const log: ContractEntry[] = [];
  const listeners = new Set<(message: PageMessage | null, raw: string) => void>();
  const css = new Map<string, string>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  let page: PageGrants = { presentation, capabilities: resolveCapabilities([], []) };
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

  const deliver = (event: string, data: unknown) => send(event, data, { event, data });

  const respond = (response: Response) => send('response', response, response);

  const init = (partial: Partial<GameInit> = {}) => deliver('game.init', { hi: 0, sound: true, ...partial });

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

  const answer = (id: string, method: string, params: Record<string, unknown>) => {
    const entry = findMethod(method);
    if (entry?.kind !== 'request') return refuse(id, 'unsupported', `${method} is not a request method`);
    const state = grantState(entry, page);
    if (state !== 'granted') return refuse(id, state, `${method} is ${state} for this page`);
    if (entry.guard(params) === null) return refuse(id, 'invalid_params', `${method} got params its guard rejects`);
    const mode = take(method);
    if (mode === 'timeout') return;
    if (typeof mode === 'string') return refuse(id, mode, `${method} was answered ${mode} by the fake host`);
    after(mode === undefined ? 0 : mode.slowMs, () => respond({ id, ok: true, result: null }));
  };

  const record = (raw: string) => {
    const message = parseMessage(raw);
    log.push({ from: 'page', raw, message });
    for (const listener of listeners) listener(message, raw);
    if (message === null || 'cancel' in message) return;
    if (message.id !== undefined) answer(message.id, message.method, message.params);
    if (autoInit && message.method === 'game.ready') after(initDelayMs, () => init(autoInit));
  };

  const installNow = () => {
    const win = scope();
    const named = [...baseModes.keys(), ...overrides.keys()].flatMap((method) => capabilityOf(method) ?? []);
    const grantedCapabilities = [...declared, ...named];
    const supported = CAPABILITIES.filter((capability) => named.includes(capability) || !unsupported.includes(capability));
    page = { presentation, capabilities: resolveCapabilities(grantedCapabilities, supported) };
    const realDocument = (globalThis as { document?: unknown }).document;
    doc = (realDocument as typeof doc) ?? recordingDocument(css);
    (win as { ReactNativeWebView?: unknown }).ReactNativeWebView = {
      postMessage: (raw: unknown) => record(String(raw)),
    };
    new Function('window', 'document', hostBootstrapScript({ ...page, viewport }))(win, doc);
    installed = true;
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
    init,
    pause: () => deliver('game.pause', {}),
    resume: () => deliver('game.resume', {}),
    sound: (on) => deliver('game.sound', { on }),
    reset: () => deliver('game.reset', {}),
    restart: () => deliver('game.restart', {}),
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
    dispose() {
      epoch += 1;
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      installScheduled = false;
    },
    async flush() {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    },
  };
}
