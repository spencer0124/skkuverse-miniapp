/*
 * __ID__'s page. A starting point: tap as often as you can in ten seconds.
 *
 * The page draws every screen, the start screen and the result included. The
 * app draws only its bar with the close button, and answers what the page asks
 * of it: haptic taps, and the events that say the page was hidden.
 *
 * It reaches the app through the SDK. bootGame (spec G2) installs the page
 * guard, waits for the host and reports the run with game.start and game.over.
 * Every other call is a domain, Haptic here, and its capability is in the
 * manifest (spec C1).
 */
import { App, Haptic, type HapticStyle } from '@skkuverse/miniapp';
import { bootGame } from '@skkuverse/miniapp/game';
import { best } from './best';
import { report } from './report';
import { advance, press, remaining, start, type Run } from './run';
import './style.css';

/** 60 Hz ticks, the unit game.over reports. */
const TICK_MS = 1000 / 60;

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('index.html has no <canvas id="game">');
const context = canvas.getContext('2d');

let run: Run = start();
let top = best();
/** Hidden by the app, or paused from its sheet: either way the clock stands still. */
let hidden = false;
let paused = false;
let last: number | null = null;
let size = { width: 0, height: 0, dpr: 1 };

const game = bootGame({
  // Until game.init arrives, game.start() refuses: no run before the host speaks.
  onInit: () => draw(),
  // The app's own buttons: play again from its result sheet, and back to the title.
  onRestart: () => {
    run = start();
    onPress();
  },
  onReset: () => {
    run = start();
    draw();
  },
  onPause: () => {
    paused = true;
    last = null;
  },
  onResume: () => {
    paused = false;
    last = null;
  },
  onViewport: () => fit(),
});

// Calls to the app open once ready() resolves, and ready() rejects outside the app.
let live = false;

// The page pauses itself while the app hides it.
App.subscribe('app.visibility', ({ visible }) => {
  hidden = !visible;
  last = null;
});

function buzz(style: HapticStyle): void {
  if (live && Haptic.isSupported()) Haptic.impact(style);
}

function onPress(): void {
  if (run.phase === 'ready') {
    if (!game.start()) return;
    // The first frame of a run charges nothing: the time since the last run's final frame was spent on the screens between.
    last = null;
  }
  const wasRunning = run.phase === 'running';
  run = press(run);
  if (wasRunning) buzz('light');
  draw();
}

function finish(): void {
  game.over({ score: run.score, ticks: Math.round(run.elapsed / TICK_MS), hit: 'time', revives: 0, revivesLeft: 0 });
  buzz('success');
  report(run.score).then(
    (kept) => {
      top = kept;
      draw();
    },
    () => undefined,
  );
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  onPress();
});

function frame(now: number): void {
  if (run.phase === 'running' && !hidden && !paused) {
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

function line(text: string, y: number, px: number, weight = 700): void {
  if (!context) return;
  context.font = `${weight} ${px}px system-ui, sans-serif`;
  context.fillText(text, size.width / 2, y);
}

function draw(): void {
  if (!context) return;
  const { width, height, dpr } = size;
  const middle = height / 2;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#1b1d1f';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  if (run.phase === 'ready') {
    line('__ID__', middle - 40, 32);
    line('Tap to start', middle + 8, 18, 500);
    line(`Best ${top}`, middle + 40, 16, 500);
  } else if (run.phase === 'running') {
    line(String(run.score), middle, 64);
    context.fillRect(width * 0.2, middle + 56, width * 0.6 * remaining(run), 6);
  } else {
    line(`Score ${run.score}`, middle - 24, 40);
    line(`Best ${top}`, middle + 16, 18, 500);
    line('Tap to play again', middle + 48, 16, 500);
  }
}

window.addEventListener('resize', fit);
fit();
requestAnimationFrame(frame);
// The first screen is drawn, so tell the app.
App.ready().then(() => (live = true), () => undefined);
