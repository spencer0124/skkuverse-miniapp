/**
 * The start, pause and result screens a game page draws itself, since the app draws only its bar. They are plain DOM:
 * each function returns a screen with `show()`, `hide()` and `destroy()`, takes the text and colors the game wants,
 * and calls back when a button is pressed. A page that does not import this entry pays nothing for it.
 *
 * The screens are styled by `@skkuverse/miniapp/game/ui/style.css`, which a game imports once. It is a file, because
 * the game headers allow no inline `<style>`. Their text is plain text, never markup.
 *
 * It imports no package, and not the SDK: the rewarded offer takes the page's `available()` and `refresh()` it calls,
 * so a page wires it to `Ads` itself.
 */
export {
  createPauseScreen,
  createResultScreen,
  createRewardedOfferScreen,
  createStartScreen,
  type GameScreen,
  type GameScreenColors,
  type PauseScreenOptions,
  type ResultContent,
  type ResultScreenOptions,
  type RewardedOfferOptions,
  type SecondaryAction,
  type StartContent,
  type StartScreenOptions,
} from './screens';
