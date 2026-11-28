import { findMethod, MAX_PARAMS_BYTES, type NotifyMethod, type NotifyParams } from './methods';
import { isCount, isRecord } from './params';
import type { Viewport } from './viewport';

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
 * - a response, `{ id, ok: true, result }` or `{ id, ok: false, error }`.
 * - an event, `{ event, data }`: unsolicited.
 *
 * Which methods exist, what unlocks each and what each may carry is the
 * registry in `methods.ts`. Names are `<namespace>.<verb>`.
 */

export type { GameOver, GamePhase, GameRect, GameStats, HapticStyle } from './params';

/** What the host tells a game page in answer to `game.ready`. */
export interface GameInit {
  /** The device best, in the game's own units. */
  hi: number;
  /** The player's sound setting. */
  sound: boolean;
}

/** Events the host sends a game page. The page obeys every one. */
export interface GameHostEvents {
  'game.init': GameInit;
  /** Stop the run's clock and its audio. */
  'game.pause': Record<string, never>;
  'game.resume': Record<string, never>;
  /** The player's sound setting changed. */
  'game.sound': { on: boolean };
  /** Back to the title, with no run started: the player closed the result. */
  'game.reset': Record<string, never>;
  /** Start a new run straight away. */
  'game.restart': Record<string, never>;
}

/** Events the app sends, keyed by name, valued by data. */
export interface HostEvents extends GameHostEvents {
  'viewport.changed': Viewport;
}

export type HostEvent = keyof HostEvents;
export type GameHostEvent = keyof GameHostEvents;

/**
 * Why a call did not succeed.
 * - `unsupported`: this host cannot serve it, or no host is there.
 * - `not_declared`: the page's manifest does not declare what it needs.
 * - `not_ready`: the page called before the host was ready for it.
 * - `invalid_params`: the params failed the method's guard.
 * - `timeout`: no answer came in time.
 * - `cancelled`: the page cancelled the request.
 * - `busy`: the host is serving another call of this kind.
 * - `rate_limited`: the page called too often.
 * - `backend`: the page's backend refused or failed. `data.code` says why.
 * - `internal`: the host failed, whatever the page did.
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
 * A request as it arrives at the app, its params as the page sent them. Its
 * method may be one the app does not know, and its params may fail the
 * method's guard, so the app answers `unsupported`, `not_declared` or
 * `invalid_params` rather than leaving the page to time out.
 */
export interface Request {
  id: string;
  method: string;
  params: Record<string, unknown>;
}

/** The page no longer wants the answer to request `id`. */
export interface Cancel {
  cancel: { id: string };
}

export type PageMessage = Notification | Request | Cancel;

export type Response =
  | { id: string; ok: true; result: unknown }
  | { id: string; ok: false; error: ProtocolError };

export type EventMessage = { [E in HostEvent]: { event: E; data: HostEvents[E] } }[HostEvent];

export type HostMessage = Response | EventMessage;

/**
 * Bumped only when the envelope itself changes. Methods come and go freely.
 * WHY: it counts the envelope's generations as the spec does, and the envelope
 * `window.skkuverse` carries a presentation and a capability map in is the third.
 */
export const PROTOCOL_VERSION = 3;

/** The DOM event the host's `receive` dispatches on `window`, with the message as `detail`. */
export const MESSAGE_EVENT = 'skkuverse:message';

/** Every event the host sends a game page. */
export const GAME_EVENTS: readonly GameHostEvent[] = [
  'game.init',
  'game.pause',
  'game.resume',
  'game.sound',
  'game.reset',
  'game.restart',
];

const ENVELOPE_BYTES = 256;
/** What a message may weigh before it is parsed: the largest params, and the envelope round them. */
const MAX_MESSAGE_BYTES = MAX_PARAMS_BYTES + ENVELOPE_BYTES;
/** The limit on the params of a request naming a method the app does not know. */
const UNKNOWN_PARAMS_BYTES = 2_048;
const ID = /^[\w-]{1,64}$/;

/** The length of `text` in UTF-8 bytes. `TextEncoder` is not in every JavaScript engine the app runs. */
function utf8Bytes(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    if (unit < 0x80) bytes += 1;
    else if (unit < 0x800) bytes += 2;
    else if (unit >= 0xd800 && unit < 0xdc00 && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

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
 * request (`id` present) is returned whatever its method and params, so the app
 * can answer instead of leaving the page to time out: whether it grants the
 * method and whether the params pass the guard are for the app to check. A
 * cancellation names the request it cancels.
 */
export function parseMessage(raw: unknown): PageMessage | null {
  // A string's length is at most its byte count, so this drops what the exact check would, without a scan.
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_BYTES || utf8Bytes(raw) > MAX_MESSAGE_BYTES) return null;
  let msg: unknown;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(msg)) return null;
  if (msg.cancel !== undefined) return parseCancel(msg);
  if (typeof msg.method !== 'string' || msg.method.length > 64) return null;

  const params = msg.params === undefined ? {} : msg.params;
  const entry = findMethod(msg.method);
  if (!isRecord(params) || utf8Bytes(JSON.stringify(params)) > (entry?.maxParamsBytes ?? UNKNOWN_PARAMS_BYTES)) return null;

  if (msg.id !== undefined) {
    if (typeof msg.id !== 'string' || !ID.test(msg.id)) return null;
    return { id: msg.id, method: msg.method, params };
  }

  if (entry?.kind !== 'notify') return null;
  const valid = entry.guard(params);
  return valid ? ({ method: entry.name, params: valid } as Notification) : null;
}

export type GameEventMessage = { [E in GameHostEvent]: { event: E; data: GameHostEvents[E] } }[GameHostEvent];

const EMPTY_GAME_EVENTS: ReadonlySet<string> = new Set<GameHostEvent>(['game.pause', 'game.resume', 'game.reset', 'game.restart']);

/**
 * One game event as the page receives it (the `detail` of `MESSAGE_EVENT`),
 * validated and rebuilt, or null. For the page: the host is trusted, but a
 * malformed event is still ignored rather than acted on.
 */
export function parseGameEvent(message: unknown): GameEventMessage | null {
  if (!isRecord(message) || typeof message.event !== 'string') return null;
  const { event } = message;
  if (EMPTY_GAME_EVENTS.has(event)) return { event, data: {} } as GameEventMessage;
  const data = message.data;
  if (!isRecord(data)) return null;
  if (event === 'game.init') {
    const { hi, sound } = data;
    if (!isCount(hi) || typeof sound !== 'boolean') return null;
    return { event, data: { hi: hi + 0, sound } };
  }
  if (event === 'game.sound') return typeof data.on === 'boolean' ? { event, data: { on: data.on } } : null;
  return null;
}
