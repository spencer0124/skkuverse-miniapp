import { App, Haptic } from '@skkuverse/miniapp';
import { bootGame } from '@skkuverse/miniapp/game';
import { createPauseScreen, createResultScreen, createStartScreen } from '@skkuverse/miniapp/game/ui';
import '@skkuverse/miniapp/game/ui/style.css';
import type { FakeHost } from '@skkuverse/miniapp/testing';
import '../../shared/host-panel.css';
import { mountHostPanel } from '../../shared/host-panel';
import { best, keep } from './best';
import { TICK_MS } from './game/constants';
import { bindInput } from './game/input';
import { GameLoop } from './game/loop';
import { playSound, silenceSound, unlockSound } from './sound/sfx';
import './style.css';

/** The score of a run: whole seconds survived. */
const secondsOf = (ticks: number): number => Math.floor((ticks * TICK_MS) / 1000);

/** Boots the game page and the message panel. An installed host, or none, is the caller's choice. */
export function bootDemo(host: FakeHost | null): void {
  const frame = document.getElementById('frame')!;
  const stage = document.getElementById('stage')!;
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;

  /** A browser has no app to leave, and until the handshake is done a call to the app throws. */
  const leave = () => {
    if (App.canClose()) App.close();
  };
  const LEAVE = { label: 'Leave', onPress: leave, available: App.canClose };

  // Each screen sits inside the phone frame, and pads itself with --sv-inset-*, so its buttons stay below the header and its close button.
  const startScreen = createStartScreen({
    parent: frame,
    title: 'Wave run',
    subtitle: 'Jump with the right half, duck with the left.',
    startLabel: 'Start',
    onStart: () => {
      unlockSound();
      startScreen.hide();
      loop.startRun();
    },
  });
  const pauseScreen = createPauseScreen({
    parent: frame,
    title: 'Paused',
    resumeLabel: 'Resume',
    onResume: () => {
      pauseScreen.hide();
      loop.resume();
    },
    secondary: [LEAVE],
  });
  const resultScreen = createResultScreen({
    parent: frame,
    title: 'You crashed',
    scoreLabel: 'Seconds',
    restartLabel: 'Play again',
    onRestart: () => {
      resultScreen.hide();
      loop.restart();
    },
    secondary: [LEAVE],
  });

  bootGame({
    // Hidden: stop the clock and wait behind the pause screen, which the player resumes by tapping. A hiding that finds the run over or not begun changes nothing.
    onPause: () => {
      if (!loop.running) return;
      loop.pause();
      pauseScreen.show();
    },
    onSilence: silenceSound,
    // The back button: pause a run, leave from any other screen.
    onBack: () => {
      if (loop.running) {
        loop.pause();
        pauseScreen.show();
      } else leave();
    },
    // The app can come after the page has drawn a screen. Draw Leave on the ones that are up.
    onReady: () => {
      pauseScreen.refresh();
      resultScreen.refresh();
    },
  });

  const loop = new GameLoop(canvas, {
    onCrash: (r) => {
      const score = secondsOf(r.ticks);
      const top = best();
      keep(score);
      resultScreen.show({ score: String(score), best: score > top ? 'New best!' : `Best ${top}` });
    },
    onHaptic: (style) => {
      if (Haptic.isSupported()) Haptic.impact(style);
    },
    onSound: playSound,
  });

  const fit = () => {
    const r = stage.getBoundingClientRect();
    loop.resize(r.width, r.height, window.devicePixelRatio || 1);
  };
  new ResizeObserver(fit).observe(stage);
  fit();
  performance.mark('first-frame');

  bindInput(stage, (i) => loop.input(i));
  loop.start();
  startScreen.show({ best: `Best ${best()}` });

  mountHostPanel({ frame, panel: document.getElementById('panel')!, host });
}
