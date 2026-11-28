import { CAPABILITIES, capabilityState, type Capability, type CapabilityMap, type CapabilityState } from './protocol/capability';
import { MESSAGE_EVENT, parsePageEvent, type PageHostEvent, type PageHostEvents } from './protocol/events';
import type { HostGlobal } from './protocol/host';
import type { Ack, HostMessage, ProtocolError, Response } from './protocol/messages';
import {
  ACK_TIMEOUT_MS,
  findMethod,
  grantState,
  type Method,
  type MethodEntry,
  type NotifyMethod,
  type NotifyParams,
  type RequestMethod,
  type RequestParams,
} from './protocol/methods';

declare global {
  interface Window {
    /** react-native-webview's channel to the app. */
    ReactNativeWebView?: { postMessage(message: string): void };
    /** Injected by the app before the page's script runs. Absent in a browser. */
    skkuverse?: HostGlobal;
  }
}

/**
 * Whether `value` has the shape of `HostGlobal`, so a host from another protocol version is no host. Its map need
 * not name every capability: a host older than this SDK has never heard of a newer one, and still hosts the page.
 */
function isHostGlobal(value: unknown): value is HostGlobal {
  if (typeof value !== 'object' || value === null) return false;
  const { protocol, presentation, capabilities } = value as Partial<HostGlobal>;
  if (typeof protocol !== 'number' || (presentation !== 'shell' && presentation !== 'game')) return false;
  return typeof capabilities === 'object' && capabilities !== null && !Array.isArray(capabilities);
}

/** The app's injected object, or undefined outside the app. */
export function host(): HostGlobal | undefined {
  if (typeof window === 'undefined') return undefined;
  const h = window.skkuverse;
  return window.ReactNativeWebView && isHostGlobal(h) ? h : undefined;
}

/**
 * Whether this page runs inside the skkuverse app. Feature detection, not a
 * user-agent guess: the app injects `window.skkuverse`, a browser does not.
 */
export function isInApp(): boolean {
  return host() !== undefined;
}

export interface HostInfo {
  /** Inside the skkuverse app's WebView. */
  inApp: boolean;
  /** The app's protocol version; 0 outside the app. */
  protocol: number;
  /** What the app says about each capability for this page. Every one is `unsupported` outside the app. */
  capabilities: Readonly<Record<Capability, CapabilityState>>;
}

/** Every capability's state, read from the host's map: one it leaves out, or gives a value that is no state, is `unsupported`. */
function stateMap(map: CapabilityMap): Readonly<Record<Capability, CapabilityState>> {
  return Object.freeze(Object.fromEntries(CAPABILITIES.map((capability) => [capability, capabilityState(map, capability)])) as Record<Capability, CapabilityState>);
}

const OUTSIDE_THE_APP = stateMap({});

/** What the host says about this page, or that there is no host. */
export function hostInfo(): HostInfo {
  const h = host();
  return h ? { inApp: true, protocol: h.protocol, capabilities: stateMap(h.capabilities) } : { inApp: false, protocol: 0, capabilities: OUTSIDE_THE_APP };
}

/** Thrown by a call the host does not serve, that the page made too early or with params the method refuses, and by a request the host answers with an error, never acks or never answers. */
export class MiniappError extends Error {
  readonly code: ProtocolError['code'];
  readonly data: ProtocolError['data'];
  constructor(error: ProtocolError) {
    super(error.message);
    this.name = 'MiniappError';
    this.code = error.code;
    this.data = error.data;
  }
}

/** What the listener tells a request in flight: the host acked it, or answered it. */
type Pending = { acknowledge(): void; answer(response: Response): void };

/** What one page's transport remembers. It belongs to the window, so a page that is loaded again starts over. */
export interface Channel {
  ready: Promise<HostInfo> | undefined;
  /** Whether `ready()` resolved: the host is there and has been told. Every call but the handshake's own waits for it. */
  readied: boolean;
  /** Called once, when `readied` becomes true. The hooks follow it, so a button drawn before it is redrawn after. */
  readyListeners: Set<() => void>;
  /** Whether the host was last told that the page handles the back button. */
  intercepting: boolean;
  /** Ends the search for the host, which is the one thing that looks for it. Set while a search may be running. */
  stopSearch: (() => void) | undefined;
  pending: Map<string, Pending>;
  listeners: Map<string, Set<(data: unknown) => void>>;
  listening: boolean;
  counter: number;
  /** The last `ads.availability` the host sent for each placement, so a page that asks late still learns it. */
  adsAvailable: Map<string, boolean>;
  /** Whether an `ads.showRewarded` is waiting on the host. The SDK refuses another until it settles. */
  adWaiting: boolean;
}

const channels = new WeakMap<object, Channel>();
const NO_WINDOW = {};

export function channel(): Channel {
  const key = typeof window === 'undefined' ? NO_WINDOW : window;
  let found = channels.get(key);
  if (!found) {
    found = {
      ready: undefined,
      readied: false,
      readyListeners: new Set(),
      intercepting: false,
      stopSearch: undefined,
      pending: new Map(),
      listeners: new Map(),
      listening: false,
      counter: 0,
      adsAvailable: new Map(),
      adWaiting: false,
    };
    channels.set(key, found);
  }
  return found;
}

/** Report an error nobody can catch: it is thrown on a microtask of its own, where the page's error handling sees it. */
export function surface(error: unknown): void {
  queueMicrotask(() => {
    throw error;
  });
}

/** Call every callback, so one that throws does not stop the rest. Its error still surfaces, on a microtask of its own. */
function callEach<A>(callbacks: Iterable<(arg: A) => void>, arg: A): void {
  for (const callback of [...callbacks]) {
    try {
      callback(arg);
    } catch (error) {
      surface(error);
    }
  }
}

function listen(ch: Channel): void {
  if (ch.listening || typeof window === 'undefined') return;
  ch.listening = true;
  window.addEventListener(MESSAGE_EVENT, (event) => {
    const msg = (event as CustomEvent<HostMessage>).detail;
    if (!msg || typeof msg !== 'object') return;
    if ('id' in msg && typeof msg.id === 'string') {
      ch.pending.get(msg.id)?.answer(msg);
      return;
    }
    if ('ack' in msg) {
      const id = (msg.ack as Partial<Ack['ack']> | null)?.id;
      if (typeof id === 'string') ch.pending.get(id)?.acknowledge();
      return;
    }
    if ('event' in msg && typeof msg.event === 'string') {
      const callbacks = ch.listeners.get(msg.event);
      const remember = msg.event === 'ads.availability';
      if (!remember && (!callbacks || callbacks.size === 0)) return;
      const data = parsePageEvent(msg.event as PageHostEvent, msg.data);
      if (data === null) return;
      if (remember) {
        const { placement, available } = data as PageHostEvents['ads.availability'];
        ch.adsAvailable.set(placement, available);
      }
      if (callbacks) callEach(callbacks, data);
    }
  });
}

/** What the host says about `entry` for this page: `unsupported` when no host is there. */
function stateOf(entry: MethodEntry): CapabilityState {
  const h = host();
  return h ? grantState(entry, h) : 'unsupported';
}

/** Whether the app grants this page `method`. */
export function isGranted(method: Method): boolean {
  const entry = findMethod(method);
  return entry !== undefined && stateOf(entry) === 'granted';
}

/**
 * Whether a call of `method` would pass the gate now: the page is ready and the host grants it. This is what a
 * domain's `isSupported()` answers, so a button drawn on it is a button whose call works.
 */
export function isCallable(method: Method): boolean {
  return channel().readied && isGranted(method);
}

/**
 * Call `listener` once, when the page becomes ready. The one signal a hook follows, instead of polling `isCallable`:
 * the host's capabilities never change after it is injected, so readiness is the only thing that turns a call on.
 * Returns the function that stops it.
 */
export function onReadyChange(listener: () => void): () => void {
  const { readyListeners } = channel();
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

/**
 * Run the sends that bring the page up with the gate open to them, then announce that the page is ready. A send that
 * throws shuts the gate again and announces nothing.
 * WHY: the gate opens before the sends, because the fake host delivers the events it held while it takes `app.ready`,
 * and a handler of one must be able to call the SDK, as it can when the real host delivers them a moment later.
 */
export function handshake(sends: () => void): void {
  const ch = channel();
  // WHY: the host delivers what it held the moment it hears `app.ready`, so the listener that remembers
  // `ads.availability` must be up before that send, or an ad that loaded early would never reach a late asker.
  listen(ch);
  ch.readied = true;
  try {
    sends();
  } catch (error) {
    ch.readied = false;
    throw error;
  }
  callEach(ch.readyListeners, undefined);
}

function refuse(code: ProtocolError['code'], message: string): never {
  throw new MiniappError({ code, message });
}

/**
 * The one place a call is held to what the host will serve, before any message
 * leaves the page. Throws `not_ready` before `ready()` resolves, then the
 * state the host reports (`not_declared`, or `unsupported`, which is also what
 * a page outside the app gets), then `invalid_params` for params that weigh
 * more than the method's limit in UTF-8 bytes, that cannot be serialized, or
 * that the method's guard refuses. Returns the params the guard rebuilt, which
 * are what is sent.
 */
function admit(entry: MethodEntry, params: object): object {
  if (!channel().readied) refuse('not_ready', `${entry.name} called before ready()`);
  const state = stateOf(entry);
  if (state !== 'granted') refuse(state, `${entry.name} is ${state}`);
  let bytes: number;
  try {
    // A page runs in a web view or a browser, and every one has `TextEncoder`: the app's own engine, which may not, parses with `utf8Bytes`.
    bytes = new TextEncoder().encode(JSON.stringify(params)).length;
  } catch {
    return refuse('invalid_params', `${entry.name} params cannot be serialized`);
  }
  if (bytes > entry.maxParamsBytes) {
    refuse('invalid_params', `${entry.name} params are ${bytes} bytes, over ${entry.maxParamsBytes}`);
  }
  const rebuilt = entry.guard(params as Record<string, unknown>);
  return rebuilt ?? refuse('invalid_params', `${entry.name} params refused`);
}

/** `admit`, then `cancelled` for a `signal` that has already aborted: what a request meets before it is posted. */
function admitRequest(entry: MethodEntry, params: object, signal: AbortSignal | undefined): object {
  const rebuilt = admit(entry, params);
  if (signal?.aborted) refuse('cancelled', `${entry.name} was cancelled before it was sent`);
  return rebuilt;
}

/**
 * Hold a request to the gate without sending it: throws the `MiniappError` `request` would throw before it posts, and
 * returns when it would post. A domain that answers a call itself uses it, so it refuses what the gate refuses first.
 */
export function checkRequest<M extends RequestMethod>(method: M, params: RequestParams[M], signal?: AbortSignal): void {
  admitRequest(findMethod(method)!, params, signal);
}

function post(message: unknown): void {
  try {
    window.ReactNativeWebView!.postMessage(JSON.stringify(message));
  } catch (error) {
    refuse('internal', `the host refused a message: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Send a notification. Throws a `MiniappError` before anything is sent when
 * the call is not admitted (see `admit`). There is no answer, so never depend
 * on it having been handled.
 */
export function notify<M extends NotifyMethod>(method: M, params: NotifyParams[M]): void {
  const entry = findMethod(method)!;
  post({ method, params: admit(entry, params) });
}

const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/**
 * Send a request and await the app's answer. Rejects with a `MiniappError`
 * before anything is sent when the call is not admitted (see `admit`).
 * Otherwise it waits in two stages. The app must ack the request within
 * `ACK_TIMEOUT_MS`, or the request rejects with `internal`, because the app
 * never took it. After the ack the app has `timeoutMs` (the method's own by
 * default, and a whole number of milliseconds a timer keeps), counted from the
 * ack, or the request rejects with `timeout`. A method whose `timeoutMs` is null
 * has no such clock: the page waits for the response, or for `signal`. An answer
 * settles the request at either stage, so an app that skips the ack is still
 * heard. The request rejects with whatever code the app sent, and with
 * `cancelled` when `signal` aborts. Each way the page gives up, `signal`, the ack
 * window and the timeout, also posts `{ cancel: { id } }`, so the app drops a
 * request it has not started.
 */
export function request<M extends RequestMethod>(
  method: M,
  params: RequestParams[M],
  { timeoutMs, signal }: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<unknown> {
  return new Promise<unknown>((resolve, reject) => {
    const entry = findMethod(method)!;
    if (entry.kind !== 'request') return refuse('unsupported', `${method} is not a request method`);
    const wait = timeoutMs ?? entry.timeoutMs;
    if (wait !== null && (!Number.isInteger(wait) || wait < 1 || wait > MAX_TIMEOUT_MS)) {
      return refuse('invalid_params', `timeoutMs must be a whole number from 1 to ${MAX_TIMEOUT_MS}, got ${wait}`);
    }
    const rebuilt = admitRequest(entry, params, signal);
    const ch = channel();
    listen(ch);
    ch.counter += 1;
    const id = `r${ch.counter}-${Math.random().toString(36).slice(2, 10)}`;
    let acked = false;
    let timer: ReturnType<typeof setTimeout>;
    const end = () => {
      ch.pending.delete(id);
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };
    /**
     * The page stops waiting: it rejects, and tells the host, so that a request still on its way is dropped and the
     * work it asked for, an ad above all, is not started for a page that has given up.
     */
    const giveUp = (error: MiniappError) => {
      end();
      reject(error);
      try {
        post({ cancel: { id } });
      } catch {
        // WHY: the request is already over for the page, whether or not the host hears the cancellation.
      }
    };
    function onAbort() {
      giveUp(new MiniappError({ code: 'cancelled', message: `${method} was cancelled` }));
    }
    timer = setTimeout(
      () => giveUp(new MiniappError({ code: 'internal', message: `${method} got no ack in ${ACK_TIMEOUT_MS}ms: the host did not take the request` })),
      ACK_TIMEOUT_MS,
    );
    ch.pending.set(id, {
      acknowledge() {
        if (acked) return;
        acked = true;
        clearTimeout(timer);
        if (wait === null) return;
        timer = setTimeout(() => giveUp(new MiniappError({ code: 'timeout', message: `${method} got no answer in ${wait}ms` })), wait);
      },
      answer(response) {
        end();
        if (response.ok) resolve(response.result);
        else reject(new MiniappError(response.error));
      },
    });
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      post({ id, method, params: rebuilt });
    } catch (error) {
      end();
      throw error;
    }
  });
}

/**
 * Subscribe to a host event. Returns the unsubscribe function. It sends
 * nothing and needs no `ready()`: the host holds events until the page's
 * `app.ready`, so a page that subscribes first misses none.
 */
export function subscribe<E extends PageHostEvent>(event: E, callback: (data: PageHostEvents[E]) => void): () => void {
  const ch = channel();
  listen(ch);
  let set = ch.listeners.get(event);
  if (!set) ch.listeners.set(event, (set = new Set()));
  const own = (data: unknown) => callback(data as PageHostEvents[E]);
  set.add(own);
  return () => {
    set.delete(own);
  };
}

/** How many callbacks listen for `event`. */
export function listenerCount(event: PageHostEvent): number {
  return channel().listeners.get(event)?.size ?? 0;
}
