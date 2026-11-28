/*
 * __ID__'s page. A starting point: tap as often as you can in ten seconds.
 *
 * The page draws every screen. The game is on the canvas, and the start, pause and result screens are the shared ones
 * from @skkuverse/miniapp/game/ui. The app draws only its bar with the close button.
 *
 * It boots through bootGame (spec G2): bootGame installs the page guard, sends app.ready and hands the page what the
 * app tells it, which is that the page was hidden or shown (pause and resume) and that the player pressed Android's
 * back button. Every other call is a domain, Haptic here, and its capability is in the manifest (spec C1).
 */
import { App, Haptic, Viewport, type HapticStyle } from '@skkuverse/miniapp';
import { bootGame } from '@skkuverse/miniapp/game';
import { createPauseScreen, createResultScreen, createStartScreen } from '@skkuverse/miniapp/game/ui';
import '@skkuverse/miniapp/game/ui/style.css';
import { best } from './best';
import { report } from './report';
import { advance, begin, pause, press, remaining, resume, start, type Run } from './run';
import './style.css';

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('index.html has no <canvas id="game">');
const context = canvas.getContext('2d');

let run: Run = start();
let last: number | null = null;
let size = { width: 0, height: 0, dpr: 1 };

/** A browser has no app to leave, and until the handshake is done a call to the app throws. */
const leave = () => {
  if (App.canClose()) App.close();
};
/** Drawn only while `App.close()` works, so a player is never offered a button that does nothing. */
const LEAVE = { label: 'Leave', onPress: leave, available: App.canClose };

const startScreen = createStartScreen({
  title: '__ID__',
  subtitle: 'Tap as often as you can in ten seconds.',
  startLabel: 'Start',
  onStart: play,
});
const pauseScreen = createPauseScreen({
  title: 'Paused',
  resumeLabel: 'Resume',
  onResume: resumeRun,
  secondary: [LEAVE],
});
const resultScreen = createResultScreen({
  title: 'Time is up',
  scoreLabel: 'Score',
  restartLabel: 'Play again',
  onRestart: play,
  secondary: [LEAVE],
});

bootGame({
  // The page was hidden: stop the clock and wait behind the pause screen, which the player resumes by tapping.
  onPause: () => {
    if (run.phase === 'running') holdRun();
  },
  // Taking the back button means offering a way out.
  onBack: () => {
    if (run.phase === 'running') holdRun();
    else if (run.phase === 'paused') resumeRun();
    else leave();
  },
  // The app can come after the page has drawn a screen. Draw Leave on the one that is up.
  onReady: () => {
    pauseScreen.refresh();
    resultScreen.refresh();
  },
});
Viewport.subscribe(() => fit());

function buzz(style: HapticStyle): void {
  if (Haptic.isSupported()) Haptic.impact(style);
}

function play(): void {
  startScreen.hide();
  resultScreen.hide();
  run = begin();
  last = null;
}

function holdRun(): void {
  run = pause(run);
  pauseScreen.show();
}

function resumeRun(): void {
  pauseScreen.hide();
  run = resume(run);
  last = null;
}

function finish(): void {
  const { score } = run;
  const top = best();
  resultScreen.show({ score: String(score), best: score > top ? 'New best!' : `Best ${top}` });
  buzz('success');
  report(score).catch(() => undefined);
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (run.phase !== 'running') return;
  run = press(run);
  buzz('light');
});

function frame(now: number): void {
  if (run.phase === 'running') {
    run = advance(run, last === null ? 0 : now - last);
    last = now;
    if (run.phase === 'over') finish();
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
  context.fillText(String(run.score), width / 2, height / 2);
  context.fillRect(width * 0.2, height / 2 + 56, width * 0.6 * remaining(run), 6);
}

window.addEventListener('resize', fit);
fit();
startScreen.show({ best: `Best ${best()}` });
requestAnimationFrame(frame);
