/** Breaks P1: after it boots it posts a request for game.over, a method the registry no longer lists. */
import { Haptic } from '@skkuverse/miniapp';
import { bootGame } from '@skkuverse/miniapp/game';

const query = new URLSearchParams(location.search);
const now = import.meta.env.DEV ? query.get('now') : null;
const status = document.querySelector('#status')!;
let score = 0;

bootGame({
  onPause: () => (status.textContent = 'paused'),
  onResume: () => (status.textContent = `score ${score}`),
  onBack: () => (status.textContent = 'back'),
});

document.querySelector('#start')!.addEventListener('click', () => {
  score += 1;
  status.textContent = `score ${score}${now === null ? '' : ` at ${now}`}`;
  if (Haptic.isSupported()) Haptic.impact('light');
});

(window as unknown as { ReactNativeWebView?: { postMessage(message: string): void } }).ReactNativeWebView?.postMessage(JSON.stringify({ id: 'over-1', method: 'game.over', params: { score: 1 } }));
