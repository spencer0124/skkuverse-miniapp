import { isCount, isRecord } from './params';
import { isViewport, type Viewport } from './viewport';

/** The events the host sends a page. */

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

/**
 * Events the host sends every page. The page draws every screen, so the host
 * tells it what the player did to the app around it, and the page decides.
 */
export interface PageHostEvents {
  /**
   * The player pressed Android's back button. The page decides what it means: pause a run, close a sheet or leave.
   */
  'app.back': Record<string, never>;
  /** The page was hidden or shown again: the app went to the background, or another screen covers it. A page that runs a clock pauses itself while it is not visible. */
  'app.visibility': { visible: boolean };
  /** The safe-area insets changed, after a rotation for example. */
  'viewport.changed': Viewport;
}

/** Events the app sends, keyed by name, valued by data. */
export interface HostEvents extends PageHostEvents, GameHostEvents {}

export type HostEvent = keyof HostEvents;
export type GameHostEvent = keyof GameHostEvents;
export type PageHostEvent = keyof PageHostEvents;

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

/**
 * The data of one page event as the page receives it, validated and rebuilt, or
 * null. For the page: the host is trusted, but a malformed event is still
 * ignored rather than acted on.
 */
export function parsePageEvent<E extends PageHostEvent>(event: E, data: unknown): PageHostEvents[E] | null;
export function parsePageEvent(event: PageHostEvent, data: unknown): PageHostEvents[PageHostEvent] | null {
  switch (event) {
    case 'app.back':
      return {};
    case 'app.visibility':
      return isRecord(data) && typeof data.visible === 'boolean' ? { visible: data.visible } : null;
    case 'viewport.changed':
      return isViewport(data) ? data : null;
  }
}
