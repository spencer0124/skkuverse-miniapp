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

function isHostGlobal(value: unknown): value is HostGlobal {
  if (typeof value !== 'object' || value === null) return false;
  const { protocol, presentation, capabilities } = value as Partial<HostGlobal>;
  if (typeof protocol !== 'number' || (presentation !== 'shell' && presentation !== 'game')) return false;
  return typeof capabilities === 'object' && capabilities !== null && !Array.isArray(capabilities);
}

export function host(): HostGlobal | undefined {
  if (typeof window === 'undefined') return undefined;
  const h = window.skkuverse;
  return window.ReactNativeWebView && isHostGlobal(h) ? h : undefined;
}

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

function stateMap(map: CapabilityMap): Readonly<Record<Capability, CapabilityState>> {
  return Object.freeze(Object.fromEntries(CAPABILITIES.map((capability) => [capability, capabilityState(map, capability)])) as Record<Capability, CapabilityState>);
}

const OUTSIDE_THE_APP = stateMap({});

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

type Pending = { acknowledge(): void; answer(response: Response): void };

export interface Channel {
  ready: Promise<HostInfo> | undefined;
  gateOpen: boolean;
  readyListeners: Set<() => void>;
  intercepting: boolean;
  stopSearch: (() => void) | undefined;
  pending: Map<string, Pending>;
  listeners: Map<string, Set<(data: unknown) => void>>;
  listening: boolean;
  counter: number;
  adsAvailable: Map<string, boolean>;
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
      gateOpen: false,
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

export function throwOnMicrotask(error: unknown): void {
  queueMicrotask(() => {
    throw error;
  });
}

function callEach<A>(callbacks: Iterable<(arg: A) => void>, arg: A): void {
  for (const callback of [...callbacks]) {
    try {
      callback(arg);
    } catch (error) {
      throwOnMicrotask(error);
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

function stateOf(entry: MethodEntry): CapabilityState {
  const h = host();
  return h ? grantState(entry, h) : 'unsupported';
}

export function isGranted(method: Method): boolean {
  const entry = findMethod(method);
  return entry !== undefined && stateOf(entry) === 'granted';
}

export function isCallable(method: Method): boolean {
  return channel().gateOpen && isGranted(method);
}

export function onReadyChange(listener: () => void): () => void {
  const { readyListeners } = channel();
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

export function handshake(sends: () => void): void {
  const ch = channel();
  listen(ch);
  ch.gateOpen = true;
  try {
    sends();
  } catch (error) {
    ch.gateOpen = false;
    throw error;
  }
  callEach(ch.readyListeners, undefined);
}

function refuse(code: ProtocolError['code'], message: string): never {
  throw new MiniappError({ code, message });
}

function admit(entry: MethodEntry, params: object): object {
  if (!channel().gateOpen) refuse('not_ready', `${entry.name} called before ready()`);
  const state = stateOf(entry);
  if (state !== 'granted') refuse(state, `${entry.name} is ${state}`);
  let bytes: number;
  try {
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

function admitRequest(entry: MethodEntry, params: object, signal: AbortSignal | undefined): object {
  const rebuilt = admit(entry, params);
  if (signal?.aborted) refuse('cancelled', `${entry.name} was cancelled before it was sent`);
  return rebuilt;
}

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

function postCancelBestEffort(id: string): void {
  try {
    post({ cancel: { id } });
  } catch {}
}

export function notify<M extends NotifyMethod>(method: M, params: NotifyParams[M]): void {
  const entry = findMethod(method)!;
  post({ method, params: admit(entry, params) });
}

const MAX_TIMEOUT_MS = 2 ** 31 - 1;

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
    const giveUp = (error: MiniappError) => {
      end();
      reject(error);
      postCancelBestEffort(id);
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

export function listenerCount(event: PageHostEvent): number {
  return channel().listeners.get(event)?.size ?? 0;
}
