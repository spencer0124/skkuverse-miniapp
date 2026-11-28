/**
 * The client a game page boots through: `bootGame` finds the host, says
 * `game.ready`, waits for `game.init`, reports the run and hands the host's
 * events to the page. It imports no package, so a game's bundle carries
 * nothing beyond this SDK's own code.
 *
 * `installPageGuard` is what `bootGame` installs first.
 */
export { bootGame, type BootOptions, type GameClient, type GameHandlers } from './boot';
export { HOST_POLL_MS, HOST_SLOW_POLL_MS, HOST_WAIT_MS } from '../watch-host';
export { installPageGuard } from './guard';
export type { GameInit } from '../protocol/events';
export type { GameOver, GamePhase, GameRect, GameStats, HapticStyle } from '../protocol/params';
export type { Viewport } from '../protocol/viewport';
