import { MESSAGE_EVENT, parseGameEvent, type GameInit } from '../protocol/events';
import type { GameOver, GamePhase, GameRect, HapticStyle } from '../protocol/params';
import { isViewport, type Viewport } from '../protocol/viewport';
import { App } from '../sdk/app';
import { host, isCallable, notify } from '../transport';
import { watchHost, type HostWatchOptions } from '../watch-host';
import { installPageGuard } from './guard';

/**
 * What a game page does when the host speaks. Every handler but `onInit` is
 * optional, and the host's word is final: a page obeys pause, sound and reset
 * rather than deciding them itself.
 */
export interface GameHandlers {
  /**
   * The host answered `game.ready`. Until it does, `start()` refuses, so no
   * run can begin.
   */
  onInit(init: GameInit): void;
  /** Stop the run's clock and its audio until `onResume`. */
  onPause?(): void;
  onResume?(): void;
  /** Sound on or off. The first setting comes in `onInit`. */
  onSound?(on: boolean): void;
  /** Back to the title, with no run started. */
  onReset?(): void;
  /** Start a new run straight away. */
  onRestart?(): void;
  /**
   * Called on every press the player really made (`pointerdown`, `keydown`),
   * before the game hears it: iOS opens audio only inside a tap, and a later
   * press wakes a context the OS suspended. Make it idempotent.
   */
  onAudioUnlock?(): void;
  /**
   * The viewport once the host is found, then on every change. The CSS
   * variables (`--sv-inset-*`) are already applied by the host; this is for a
   * canvas or other layout done in script.
   */
  onViewport?(viewport: Viewport): void;
  /**
   * Called at most once: the host had not appeared after `waitMs`, or it does
   * not present this page as a game (a browser, or the app's shell). Show nothing
   * interactive. A host that is merely late can still appear: `bootGame` keeps
   * looking, sends `game.ready` when it does, and `onInit` follows, so a page
   * leaves this state there.
   */
  onNoHost?(): void;
  /** Where the host may anchor its title, sent with `game.ready`. */
  rect?(): GameRect | null | undefined;
}

export type BootOptions = HostWatchOptions;

/** What a page reports through. Every call is a no-op outside a game host, and before its `App.ready()` has resolved. */
export interface GameClient {
  /** What `game.init` said, or null before it arrived. */
  readonly init: GameInit | null;
  /** Report that a run began. Refused, and false, before `game.init`. */
  start(): boolean;
  phase(phase: GamePhase): void;
  /** A rectangle the host draws over moved. */
  layout(rect: GameRect): void;
  haptic(style: HapticStyle): void;
  /** The run ended. Send it once a run. */
  over(result: GameOver): void;
  /** Stop listening and looking for the host. For tests and hot reloads. */
  dispose(): void;
}

/**
 * Boot a game page. Call it first in the page's entry.
 *
 * In order: installs the page guard, subscribes to the host's events, then
 * looks for the host (`watchHost`) and, once it is there, shakes hands with
 * `App.ready()` and sends `game.ready`. It looks every `pollMs` for `waitMs`,
 * then calls `onNoHost`, then keeps looking every `slowPollMs` and on `load`
 * and `pageshow` until the host appears: a host that is merely late still gets
 * its game. A host that does not present the page as a game ends the search.
 * A run may start only after `game.init`.
 *
 * It installs no visibility or focus handler: pausing is the host's call. A
 * page that wants to know how often it was hidden counts it for telemetry.
 */
export function bootGame(handlers: GameHandlers, options: BootOptions = {}): GameClient {
  installPageGuard();
  let init: GameInit | null = null;
  let disposed = false;

  const onMessage = (event: Event) => {
    const detail = (event as CustomEvent<unknown>).detail;
    const message = parseGameEvent(detail);
    if (!message) {
      const raw = detail as { event?: unknown; data?: unknown } | null;
      if (raw && typeof raw === 'object' && raw.event === 'viewport.changed' && isViewport(raw.data)) {
        handlers.onViewport?.(raw.data);
      }
      return;
    }
    if (message.event === 'game.init') {
      init = message.data;
      handlers.onInit(message.data);
      return;
    }
    // The host speaks only after `game.ready`, and a page acts on nothing
    // before it knows the host.
    if (!init) return;
    switch (message.event) {
      case 'game.pause':
        handlers.onPause?.();
        break;
      case 'game.resume':
        handlers.onResume?.();
        break;
      case 'game.sound':
        handlers.onSound?.(message.data.on);
        break;
      case 'game.reset':
        handlers.onReset?.();
        break;
      case 'game.restart':
        handlers.onRestart?.();
        break;
    }
  };

  const onPress = (event: Event) => {
    if (event.isTrusted) handlers.onAudioUnlock?.();
  };

  const hasWindow = typeof window !== 'undefined';
  if (hasWindow) {
    window.addEventListener(MESSAGE_EVENT, onMessage);
    if (handlers.onAudioUnlock) {
      window.addEventListener('pointerdown', onPress, { capture: true });
      window.addEventListener('keydown', onPress, { capture: true });
    }
  }

  let saidNoHost = false;
  const noHost = () => {
    if (saidNoHost) return;
    saidNoHost = true;
    handlers.onNoHost?.();
  };

  const stopWatching = watchHost(
    host,
    (found) => {
      if (found.presentation !== 'game') {
        noHost();
        return;
      }
      void App.ready().then(() => {
        if (disposed) return;
        handlers.onViewport?.(found.getViewport());
        const rect = handlers.rect?.();
        notify('game.ready', rect ? { rect } : {});
      }, noHost);
    },
    noHost,
    options,
  );

  /** A call is a no-op outside a game host that has finished the handshake, as it always has been. */
  const live = () => isCallable('game.ready');

  return {
    get init() {
      return init;
    },
    start() {
      if (!init || disposed) return false;
      notify('game.start', {});
      return true;
    },
    phase(phase) {
      if (live()) notify('game.phase', { phase });
    },
    layout(rect) {
      if (live()) notify('game.layout', { rect });
    },
    haptic(style) {
      if (isCallable('haptic.impact')) notify('haptic.impact', { style });
    },
    over(result) {
      if (live()) notify('game.over', result);
    },
    dispose() {
      disposed = true;
      stopWatching();
      if (!hasWindow) return;
      window.removeEventListener(MESSAGE_EVENT, onMessage);
      window.removeEventListener('pointerdown', onPress, { capture: true });
      window.removeEventListener('keydown', onPress, { capture: true });
    },
  };
}
