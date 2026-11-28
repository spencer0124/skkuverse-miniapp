/*
 * __ID__'s page. A starting point: tap as often as you can in ten seconds.
 *
 * The page draws every screen. The game is on the canvas, and the start, pause and result screens are the shared ones
 * from @skkuverse/miniapp/game/ui. The app draws only its bar with the close button.
 *
 * It boots through bootGame (spec G2): bootGame installs the page guard, sends app.ready and hands the page what the
 * app tells it, which is that the page was hidden or shown (pause and resume) and that the player pressed Android's
 * back button.
 */
import { App, Haptic, Viewport } from '@skkuverse/miniapp';
import { bootGame } from '@skkuverse/miniapp/game';
import { createPauseScreen, createResultScreen, createStartScreen } from '@skkuverse/miniapp/game/ui';
import '@skkuverse/miniapp/game/ui/style.css';
import './style.css';

const RUN_MS = 10_000;

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('index.html has no <canvas id="game">');
const context = canvas.getContext('2d');

type Phase = 'ready' | 'running' | 'paused' | 'crashed';
let phase: Phase = 'ready';
let score = 0;
let best = 0;
/** Time charged to the run, so a pause holds the clock. */
let elapsed = 0;
let last: number | null = null;
let size = { width: 0, height: 0, dpr: 1 };

/** A browser has no app to leave, and until the handshake is done a call to the app throws. */
const leave = () => {
  if (App.canClose()) App.close();
};
/** Drawn only while `App.close()` works, so a player is never offered a button that does nothing. */
const LEAVE = { label: 'Leave', onPress: leave, available: App.canClose };

const start = createStartScreen({
  title: '__ID__',
  subtitle: 'Tap as often as you can in ten seconds.',
  startLabel: 'Start',
  onStart: run,
});
const pause = createPauseScreen({
  title: 'Paused',
  resumeLabel: 'Resume',
  onResume: resume,
  secondary: [LEAVE],
});
const result = createResultScreen({
  title: 'Time is up',
  scoreLabel: 'Score',
  restartLabel: 'Play again',
  onRestart: run,
  secondary: [LEAVE],
});

bootGame({
  // The page was hidden: stop the clock and wait behind the pause screen, which the player resumes by tapping.
  onPause: () => {
    if (phase === 'running') pauseRun();
  },
  // Taking the back button means offering a way out.
  onBack: () => {
    if (phase === 'running') pauseRun();
    else if (phase === 'paused') resume();
    else leave();
  },
  // The app can come after the page has drawn a screen. Draw Leave on the one that is up.
  onReady: () => {
    pause.refresh();
    result.refresh();
  },
});
Viewport.subscribe(() => fit());

function run(): void {
  start.hide();
  result.hide();
  score = 0;
  elapsed = 0;
  last = null;
  phase = 'running';
}

function pauseRun(): void {
  phase = 'paused';
  pause.show();
}

function resume(): void {
  pause.hide();
  last = null;
  phase = 'running';
}

function over(): void {
  phase = 'crashed';
  const record = score > best;
  best = Math.max(best, score);
  result.show({ score: String(score), best: record ? 'New best!' : `Best ${best}` });
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (phase !== 'running') return;
  score += 1;
  if (Haptic.isSupported()) Haptic.impact('light');
});

function frame(now: number): void {
  if (phase === 'running') {
    elapsed += last === null ? 0 : now - last;
    last = now;
    if (elapsed >= RUN_MS) over();
  }
  draw();
  requestAnimationFrame(frame);
}

function fit(): void {
  if (!canvas) return;
  size = { width: canvas.clientWidth, height: canvas.clientHeight, dpr: window.devicePixelRatio || 1 };
  canvas.width = Math.round(size.width * size.dpr);
  canvas.height = Math.round(size.height * size.dpr);
  draw();
}

function draw(): void {
  if (!context) return;
  const { width, height, dpr } = size;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#1b1d1f';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = '700 64px system-ui, sans-serif';
  context.fillText(String(score), width / 2, height / 2);
  const left = Math.max(0, 1 - elapsed / RUN_MS);
  context.fillRect(width * 0.2, height / 2 + 56, width * 0.6 * left, 6);
}

window.addEventListener('resize', fit);
fit();
start.show();
requestAnimationFrame(frame);
