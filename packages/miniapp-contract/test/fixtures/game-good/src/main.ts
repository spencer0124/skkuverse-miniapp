/** A game that keeps every rule the runner holds a game to: it boots through bootGame, posts only what the app accepts, and leaves nothing. */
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
