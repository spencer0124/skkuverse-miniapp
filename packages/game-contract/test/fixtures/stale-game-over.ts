/*
 * A FIXTURE, not a game: a page that boots as a game page does and then posts a `game.over`, the message of a protocol
 * the app no longer speaks. The contract's tests assert that it fails every-message-parses.
 */
import { bootGame } from '@skkuverse/miniapp/game';

bootGame({ onPause() {} });

// BROKEN ON PURPOSE: the app drops it as a method it does not know.
setTimeout(() => {
  window.ReactNativeWebView?.postMessage(
    JSON.stringify({ method: 'game.over', params: { score: 1, ticks: 1, hit: null, revives: 0, revivesLeft: 0 } }),
  );
}, 2_000);
