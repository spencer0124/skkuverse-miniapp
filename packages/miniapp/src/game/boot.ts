import { App, type ReadyOptions } from '../sdk/app';
import { MiniappError } from '../transport';
import { installPageGuard } from './guard';

/**
 * What a game page does when the app around it speaks. The page draws every screen, so these are events, not
 * orders: the page decides what each one means for its run.
 */
export interface GameHandlers {
  /**
   * The page is hidden: the app went to the background, or another screen covers it. Stop the run's clock. Called
   * once per hiding, and never while the page is already hidden.
   */
  onPause(): void;
  /**
   * The page is visible again. A page may resume its run here, or keep it paused until the player taps.
   */
  onResume?(): void;
  /**
   * The player pressed Android's back button. Taking it takes the button from the app, whose default is to ask the
   * player to confirm leaving, so the page must offer a way out: `App.close()`. A page that passes no `onBack` keeps
   * the default.
   */
  onBack?(): void;
  /**
   * `true` the moment the page is hidden and `false` when it is visible again, for the page's audio. Sound stops at
   * once in the background, and plays again on return, whether or not the run resumes.
   */
  onSilence?(silent: boolean): void;
}

export type BootOptions = ReadyOptions;

/**
 * Boot a game page. Call it first in the page's entry.
 *
 * It installs the page guard, subscribes to `app.visibility` (and to `app.back` when the page has an `onBack`), and
 * sends `app.ready` once the entry module has run to its end, so a handler can name anything the module declares
 * after this call. A host that does not appear within the wait leaves the page playing on its own, as in a browser.
 *
 * Returns the function that stops listening. For tests and hot reloads.
 */
export function bootGame(handlers: GameHandlers, options: BootOptions = {}): () => void {
  installPageGuard();
  let stopped = false;
  let hidden = false;

  const offVisibility = App.subscribe('app.visibility', ({ visible }) => {
    const nowHidden = !visible;
    if (stopped || nowHidden === hidden) return;
    hidden = nowHidden;
    if (hidden) {
      handlers.onSilence?.(true);
      handlers.onPause();
    } else {
      handlers.onSilence?.(false);
      handlers.onResume?.();
    }
  });
  const offBack = handlers.onBack ? App.subscribe('app.back', () => handlers.onBack?.()) : undefined;

  // WHY: the fake host and a real one deliver the events they held the moment they hear `app.ready`, and a handler
  // that names a `const` declared below this call would reach it before it exists.
  queueMicrotask(() => {
    if (stopped) return;
    App.ready(options).catch((error: unknown) => {
      // No host is the page in a browser. Any other failure is the handshake breaking.
      if (!(error instanceof MiniappError && error.code === 'unsupported')) throw error;
    });
  });

  return () => {
    stopped = true;
    offVisibility();
    offBack?.();
  };
}
