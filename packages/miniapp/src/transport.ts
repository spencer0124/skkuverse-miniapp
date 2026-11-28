import { CAPABILITIES, type Capability, type CapabilityState } from './protocol/capability';
import { MESSAGE_EVENT, type HostEvent, type HostEvents } from './protocol/events';
import type { HostGlobal } from './protocol/host';
import type { HostMessage, ProtocolError } from './protocol/messages';
import {
  findMethod,
  grantState,
  type Method,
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

const STATES: ReadonlySet<unknown> = new Set<CapabilityState>(['granted', 'not_declared', 'unsupported']);

/** Whether `value` has the shape of `HostGlobal`, so a host from another protocol version is no host. */
function isHostGlobal(value: unknown): value is HostGlobal {
  if (typeof value !== 'object' || value === null) return false;
  const { protocol, presentation, capabilities } = value as Partial<HostGlobal>;
  if (typeof protocol !== 'number' || (presentation !== 'shell' && presentation !== 'game')) return false;
  if (typeof capabilities !== 'object' || capabilities === null) return false;
  return CAPABILITIES.every((capability) => STATES.has(capabilities[capability]));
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

/** What the host says about `method` for this page: `unsupported` when no host is there. */
function stateOf(method: Method): CapabilityState {
  const h = host();
  const entry = findMethod(method);
  return h && entry ? grantState(entry, h) : 'unsupported';
}

/** Whether the app grants this page `method`. */
export function isGranted(method: Method): boolean {
  return stateOf(method) === 'granted';
}

function post(message: unknown): void {
  window.ReactNativeWebView!.postMessage(JSON.stringify(message));
}

/**
 * Send a notification. A no-op outside the app and for a method the app does
 * not grant. There is no answer, so never depend on it having happened.
 */
export function notify<M extends NotifyMethod>(method: M, params: NotifyParams[M]): void {
  if (!isGranted(method)) return;
  post({ method, params });
}

/** Thrown by `request` when the app answers with an error, or never answers. */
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

type Pending = { resolve(value: unknown): void; reject(error: MiniappError): void; timer: ReturnType<typeof setTimeout> };

const pending = new Map<string, Pending>();
const listeners = new Map<string, Set<(data: unknown) => void>>();
let listening = false;
let counter = 0;

function listen(): void {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener(MESSAGE_EVENT, (event) => {
    const msg = (event as CustomEvent<HostMessage>).detail;
    if (!msg || typeof msg !== 'object') return;
    if ('id' in msg && typeof msg.id === 'string') {
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.ok) entry.resolve(msg.result);
      else entry.reject(new MiniappError(msg.error));
      return;
    }
    if ('event' in msg && typeof msg.event === 'string') {
      for (const cb of listeners.get(msg.event) ?? []) cb(msg.data);
    }
  });
}

/**
 * Send a request and await the app's answer. Rejects with a `MiniappError`
 * before anything is sent when the host does not serve the method: its code is
 * `not_declared` or `unsupported`, the state the host reports, and `unsupported`
 * outside the app. Otherwise `timeout` when no answer arrives in `timeoutMs`
 * (the method's own by default), or whatever code the app sent.
 */
export function request<M extends RequestMethod>(
  method: M,
  params: RequestParams[M],
  { timeoutMs }: { timeoutMs?: number } = {},
): Promise<unknown> {
  const entry = findMethod(method);
  const state = stateOf(method);
  if (entry?.kind !== 'request' || state !== 'granted') {
    const code = state === 'granted' ? 'unsupported' : state;
    return Promise.reject(new MiniappError({ code, message: `${method} is not available here: ${code}` }));
  }
  const wait = timeoutMs ?? entry.timeoutMs;
  listen();
  counter += 1;
  const id = `r${counter}-${Math.random().toString(36).slice(2, 10)}`;
  return new Promise<unknown>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new MiniappError({ code: 'timeout', message: `${method} got no answer in ${wait}ms` }));
    }, wait);
    pending.set(id, { resolve, reject, timer });
    post({ id, method, params });
  });
}

/** Subscribe to an app event. Returns the unsubscribe function. */
export function onEvent<E extends HostEvent>(event: E, callback: (data: HostEvents[E]) => void): () => void {
  listen();
  let set = listeners.get(event);
  if (!set) listeners.set(event, (set = new Set()));
  const cb = callback as (data: unknown) => void;
  set.add(cb);
  return () => {
    set!.delete(cb);
  };
}
