import type { HostEvent, HostEvents } from './events';
import { findMethod, MAX_PARAMS_BYTES, type NotifyMethod, type NotifyParams } from './methods';
import { isRecord } from './params';
import { utf8Bytes } from './utf8';

/**
 * The messages a miniapp page and the skkuverse app exchange.
 *
 * Page → app, through `window.ReactNativeWebView.postMessage(JSON)`:
 * - a notification, `{ method, params }`: fire and forget.
 * - a request, `{ id, method, params }`: the app answers with exactly one
 *   response carrying the same `id`.
 * - a cancellation, `{ cancel: { id } }`: the page no longer wants the answer
 *   to request `id`.
 *
 * App → page, through `window.skkuverse.receive(JSON)`:
 * - an ack, `{ ack: { id } }`: the app took request `id` and has started on it.
 * - a response, `{ id, ok: true, result }` or `{ id, ok: false, error }`.
 * - an event, `{ event, data }`: unsolicited.
 *
 * Which methods exist, what unlocks each and what each may carry is the
 * registry in `methods.ts`. Names are `<namespace>.<verb>`.
 */

/**
 * Why a call did not succeed.
 * - `unsupported`: this host cannot serve it, or no host is there.
 * - `not_declared`: the page's manifest does not declare what it needs.
 * - `not_ready`: the page called before the host was ready for it.
 * - `invalid_params`: the params failed the method's guard.
 * - `timeout`: the host acked the request and no answer came in time.
 * - `cancelled`: the page cancelled the request.
 * - `busy`: the host is serving another call of this kind.
 * - `rate_limited`: the page called too often.
 * - `backend`: the page's backend refused or failed. `data.code` says why.
 * - `internal`: the host failed, whatever the page did, or never acked the request.
 */
export type ErrorCode =
  | 'unsupported'
  | 'not_declared'
  | 'not_ready'
  | 'invalid_params'
  | 'timeout'
  | 'cancelled'
  | 'busy'
  | 'rate_limited'
  | 'backend'
  | 'internal';

export interface ProtocolError {
  code: ErrorCode;
  message: string;
  /** What the code alone does not say, such as `{ code }`, the backend's own error code. */
  data?: Readonly<Record<string, unknown>>;
}

export type Notification = {
  [M in NotifyMethod]: { id?: undefined; method: M; params: NotifyParams[M] };
}[NotifyMethod];

/**
 * A request as it arrives at the app. Its method may be one the app does not
 * know, and its params may fail the method's guard, so the app answers
 * `unsupported`, `not_declared` or `invalid_params` rather than leaving the
 * page to time out. `params` is what the method's guard rebuilt from the
 * fields it declares, never the page's own object, and null when the method is
 * unknown or the guard refused them: the app answers and reads nothing.
 *
 * A field a method takes whole passes through as parsed JSON, on a request or a
 * notification: `backend.call`'s `data` and `analytics.track`'s `params`. Either
 * may carry an own `__proto__` key, so the app must not merge one into another
 * object (`Object.assign`, a spread or a deep merge).
 */
export interface Request {
  id: string;
  method: string;
  params: Record<string, unknown> | null;
}

/** The page no longer wants the answer to request `id`. */
export interface Cancel {
  cancel: { id: string };
}

export type PageMessage = Notification | Request | Cancel;

/**
 * The app took request `id` and has started on it: it parsed, the page is granted the method, and its params passed
 * the guard. It is not an answer. A request the app refuses gets a response with the error and no ack.
 */
export interface Ack {
  ack: { id: string };
}

export type Response =
  | { id: string; ok: true; result: unknown }
  | { id: string; ok: false; error: ProtocolError };

export type EventMessage = { [E in HostEvent]: { event: E; data: HostEvents[E] } }[HostEvent];

export type HostMessage = Ack | Response | EventMessage;

/**
 * Bumped only when the envelope itself changes. Methods come and go freely.
 * WHY: 3, not 2, so that the number is the spec's generation: the manifest and the envelope are both v3.
 */
export const PROTOCOL_VERSION = 3;

const ENVELOPE_BYTES = 256;
/** What a message may weigh before it is parsed: the largest params, and the envelope round them. */
const MAX_MESSAGE_BYTES = MAX_PARAMS_BYTES + ENVELOPE_BYTES;
/** The limit on the params of a request naming a method the app does not know. */
const UNKNOWN_PARAMS_BYTES = 2_048;
const ID = /^[\w-]{1,64}$/;

function parseCancel(msg: Record<string, unknown>): Cancel | null {
  if (msg.method !== undefined || msg.id !== undefined) return null;
  const { cancel } = msg;
  if (!isRecord(cancel) || typeof cancel.id !== 'string' || !ID.test(cancel.id)) return null;
  return { cancel: { id: cancel.id } };
}

/**
 * One message from the page, validated, or null. For the app: anything that
 * does not parse is dropped without a word, like any other untrusted input.
 *
 * The message and its params are held to the registry's limits in UTF-8 bytes.
 * A notification must name a notify method with params its guard accepts. A
 * request (`id` present) is returned whatever its method, so the app can answer
 * instead of leaving the page to time out: its params are what the method's
 * guard rebuilt, or null when the method is unknown or the guard refuses them,
 * and whether the app grants the method is for the app to check. A request over
 * the limit is dropped like a notification: the SDK refuses one before it
 * leaves the page. A cancellation names the request it cancels.
 */
export function parseMessage(raw: unknown): PageMessage | null {
  // A string's length is at most its byte count, so this drops what the exact check would, without a scan.
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_BYTES || utf8Bytes(raw) > MAX_MESSAGE_BYTES) return null;
  try {
    return parseWire(JSON.parse(raw));
  } catch {
    // QUIRK(Hermes): `JSON.stringify` throws on a payload nested deeper than the engine's stack, which V8 survives.
    return null;
  }
}

function parseWire(msg: unknown): PageMessage | null {
  if (!isRecord(msg)) return null;
  if (msg.cancel !== undefined) return parseCancel(msg);
  if (typeof msg.method !== 'string' || msg.method.length > 64) return null;

  const params = msg.params === undefined ? {} : msg.params;
  const entry = findMethod(msg.method);
  if (!isRecord(params) || utf8Bytes(JSON.stringify(params)) > (entry?.maxParamsBytes ?? UNKNOWN_PARAMS_BYTES)) return null;

  if (msg.id !== undefined) {
    if (typeof msg.id !== 'string' || !ID.test(msg.id)) return null;
    const rebuilt = entry?.guard(params) ?? null;
    return { id: msg.id, method: msg.method, params: rebuilt as Record<string, unknown> | null };
  }

  if (entry?.kind !== 'notify') return null;
  const valid = entry.guard(params);
  return valid ? ({ method: entry.name, params: valid } as Notification) : null;
}
