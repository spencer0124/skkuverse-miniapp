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

const secondsOf = (ticks: number): number => Math.floor((ticks * TICK_MS) / 1000);

export function bootDemo(host: FakeHost | null): void {
  const frame = document.getElementById('frame')!;
  const stage = document.getElementById('stage')!;
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;

  const leave = () => {
    if (App.canClose()) App.close();
  };
  const LEAVE = { label: 'Leave', onPress: leave, available: App.canClose };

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
    onPause: () => {
      if (!loop.running) return;
      loop.pause();
      pauseScreen.show();
    },
    onSilence: silenceSound,
    onBack: () => {
      if (loop.running) {
        loop.pause();
        pauseScreen.show();
      } else leave();
    },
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
