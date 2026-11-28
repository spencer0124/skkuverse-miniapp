import { App, releaseHostSearch, type ReadyOptions } from '../sdk/app';
import { MiniappError, onReadyChange, surface } from '../transport';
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
   * The page is visible again. Called after every hiding, including one that found the run already paused by the
   * player, so the page decides whether to unpause: resume here only a run that the hiding paused, or keep it paused
   * until the player taps.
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
  /**
   * The host is connected and the app's calls work: `App.canClose()` and every domain's `isSupported()` are true from
   * here, however late the host came. Called once, after the handshake, and never in a browser. Redraw what waited on
   * them, such as a leave button.
   */
  onReady?(): void;
}

export type BootOptions = ReadyOptions;

/** Run a handler on its own: one that throws does not keep the next from running, and its error surfaces on a microtask. */
function isolated(call: () => void): void {
  try {
    call();
  } catch (error) {
    surface(error);
  }
}

/**
 * Boot a game page. Call it first in the page's entry.
 *
 * It installs the page guard, subscribes to `app.visibility` (and to `app.back` when the page has an `onBack`), and
 * sends `app.ready` once the entry module has run to its end, so a handler can name anything the module declares
 * after this call. That is one microtask: an entry module with a top-level `await` before those declarations has not
 * run to its end by then, so declare what a handler names above the `await`, or call `bootGame` after it.
 *
 * A host that does not appear within the wait leaves the page playing on its own, as in a browser, and says nothing.
 * The SDK goes on looking, slowly, and connects a host that comes later: the handlers then hear what the host held.
 * A handshake that breaks for any other reason surfaces as an error. A handler that throws does not keep the others
 * from running, and its error surfaces too.
 *
 * Returns the function that stops listening and looking. For tests and hot reloads.
 */
export function bootGame(handlers: GameHandlers, options: BootOptions = {}): () => void {
  installPageGuard();
  let stopped = false;
  let asked = false;
  let hidden = false;

  const offVisibility = App.subscribe('app.visibility', ({ visible }) => {
    const nowHidden = !visible;
    if (stopped || nowHidden === hidden) return;
    hidden = nowHidden;
    if (hidden) {
      isolated(() => handlers.onSilence?.(true));
      isolated(() => handlers.onPause());
    } else {
      isolated(() => handlers.onSilence?.(false));
      isolated(() => handlers.onResume?.());
    }
  });
  const offBack = handlers.onBack ? App.subscribe('app.back', () => isolated(() => handlers.onBack?.())) : undefined;
  const offReady = handlers.onReady ? onReadyChange(() => isolated(() => handlers.onReady?.())) : undefined;

  // WHY: the fake host and a real one deliver the events they held the moment they hear `app.ready`, and a handler
  // that names a `const` declared below this call would reach it before it exists. A macrotask or `DOMContentLoaded`
  // is no safer: the browser fires both while a module that awaits at its top level is still suspended (measured in
  // Chromium 158).
  queueMicrotask(() => {
    if (stopped) return;
    asked = true;
    App.ready(options).catch((error: unknown) => {
      // No host is the page in a browser, and the SDK keeps looking. Any other failure is the handshake breaking.
      if (!(error instanceof MiniappError && error.code === 'unsupported')) surface(error);
    });
  });

  return () => {
    stopped = true;
    offVisibility();
    offBack?.();
    offReady?.();
    if (asked) releaseHostSearch();
  };
}
