import { animate, FixedStep, PhaseMachine, strongerHaptic, type HapticStyle, type Phase } from '../kit/loop';
import { newSeed } from '../kit/rng';
import type { CueName } from '../sound/sfx';
import { BIG_MILESTONE_POINTS, TICK_MS } from './constants';
import { beginRun, createGame, resultOf, step, type GameResult, type GameState, type Input } from './engine';
import { Renderer, type Overlay } from './render/draw';

export type { Phase };

export interface LoopCallbacks {
  onCrash(result: GameResult): void;
  onHaptic(style: HapticStyle): void;
  onSound(cue: CueName): void;
}

export class GameLoop {
  private state: GameState;
  private readonly renderer: Renderer;
  private queue: Input[] = [];
  private readonly machine: PhaseMachine;
  private readonly clock = new FixedStep(TICK_MS);
  private stopFrames: (() => void) | null = null;
  private readonly overlay: Overlay;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly callbacks: LoopCallbacks,
  ) {
    this.renderer = new Renderer(canvas, () => callbacks.onSound('splash'));
    this.state = createGame(newSeed());
    this.overlay = { crashedAt: null, doubleJump: null };
    this.machine = new PhaseMachine({
      onPhase: () => {},
      begin: () => this.begin(),
      fresh: () => this.fresh(),
      pause: () => this.releaseHeldInputsOnNextTick(),
      resume: () => this.clock.restart(),
    });
  }

  private get phase(): Phase {
    return this.machine.phase;
  }

  get running(): boolean {
    return this.phase === 'running';
  }

  start(): void {
    this.clock.restart();
    this.stopFrames = animate((now) => this.frame(now));
  }

  stop(): void {
    this.stopFrames?.();
  }

  resize(w: number, h: number, dpr: number): void {
    this.renderer.resize(w, h, dpr);
    this.renderer.render(this.state, 1, performance.now(), this.overlay);
  }

  input(i: Input): void {
    if (this.phase === 'crashed') return;
    if (this.phase === 'paused') return;
    if (this.phase === 'ready') return;
    this.queue.push(i);
  }

  private releaseHeldInputsOnNextTick(): void {
    this.queue.push('jumpEnd', 'duckEnd');
  }

  private begin(): void {
    beginRun(this.state);
    this.clock.restart();
  }

  private fresh(): void {
    this.state = createGame(newSeed());
    this.renderer.reset();
    this.overlay.crashedAt = null;
    this.overlay.doubleJump = null;
    this.queue = [];
  }

  startRun(): void {
    this.machine.start();
  }

  restart(): void {
    this.machine.restart();
  }

  pause(): void {
    this.machine.pause();
  }

  resume(): void {
    this.machine.resume();
  }

  private frame(now: number): void {
    this.clock.advance(
      now,
      () => this.phase === 'running',
      () => this.tick(now),
    );
    const alpha = this.clock.alpha(this.phase === 'running');
    this.renderer.render(this.state, alpha, now, this.overlay);
  }

  private tick(now: number): void {
    const inputs = this.queue;
    this.queue = [];
    step(this.state, inputs);
    const s = this.state;
    let haptic: HapticStyle | null = null;
    let chime: CueName | null = null;
    for (const e of s.events) {
      switch (e.type) {
        case 'jump':
          if (e.double) {
            this.overlay.doubleJump = { at: now, y: s.player.jumpBase };
            this.callbacks.onSound('doubleJump');
            haptic = strongerHaptic(haptic, 'soft');
          } else {
            this.callbacks.onSound('jump');
          }
          break;
        case 'dive':
          this.callbacks.onSound('dive');
          break;
        case 'land':
          if (e.hard) {
            this.callbacks.onSound('land');
            haptic = strongerHaptic(haptic, 'rigid');
          }
          break;
        case 'milestone':
          chime = e.at % BIG_MILESTONE_POINTS === 0 ? 'thousand' : 'milestone';
          haptic = strongerHaptic(haptic, chime === 'thousand' ? 'medium' : 'light');
          break;
        case 'crash':
          this.callbacks.onSound('crash');
          haptic = strongerHaptic(haptic, 'heavy');
          break;
      }
    }
    if (chime) this.callbacks.onSound(chime);
    if (haptic) this.callbacks.onHaptic(haptic);
    if (s.status === 'crashed') this.crash(now);
  }

  private crash(now: number): void {
    this.overlay.crashedAt = now;
    const result = resultOf(this.state);
    this.machine.crash();
    this.callbacks.onCrash(result);
  }
}
