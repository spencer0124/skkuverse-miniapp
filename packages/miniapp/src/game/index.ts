/**
 * The small helper a game page boots through. The page draws every screen and the app draws only its bar, so a game
 * speaks no protocol of its own: `bootGame` installs the page guard, sends `app.ready` and turns the app's
 * `app.visibility` and `app.back` into the callbacks a game loop wants. Everything else a game asks of the app is
 * a domain of `@skkuverse/miniapp`, and the shared start, pause and result screens are in
 * `@skkuverse/miniapp/game/ui`.
 *
 * It imports no package, so a game's bundle carries nothing beyond this SDK's own code.
 */
export { bootGame, type BootOptions, type GameHandlers } from './boot';
export { installPageGuard } from './guard';
