import { isCount, isRecord } from './params';
import type { Viewport } from './viewport';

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

/** Events the app sends, keyed by name, valued by data. */
export interface HostEvents extends GameHostEvents {
  'viewport.changed': Viewport;
}

export type HostEvent = keyof HostEvents;
export type GameHostEvent = keyof GameHostEvents;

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
