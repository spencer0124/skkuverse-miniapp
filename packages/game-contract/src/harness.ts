/**
 * Plays a game page against the SDK's fake host and holds it to the protocol
 * contract (`checkGameContract` from `@skkuverse/miniapp/testing`). A game draws every
 * screen and speaks no protocol of its own, so what the runner can judge is what the
 * page sends the app: that it says `app.ready` once the host is there, and that every
 * message it posts parses.
 *
 * It runs inside vitest, in node with a happy-dom window, not in a browser:
 *
 * - The page is the real one. For a built game it is the module `vite build`
 *   wrote to `dist/assets/`, with the real `bootGame` bundled in; the markup is
 *   `dist/index.html`'s body. A source entry works the same way, which is how
 *   the template and the broken fixture are checked.
 * - The page gets a happy-dom `Window` of its own as `window` and `document`,
 *   rather than vitest's happy-dom environment. The page guard pins the
 *   clock and the timers on `window` for good, and in that environment
 *   `window` is the runner's own global, which vitest reassigns between
 *   suites. Bare `setTimeout`, `setImmediate`, `performance` and `Date` stay
 *   the runner's, faked by vitest before the page boots; `requestAnimationFrame`
 *   is a 60 Hz frame on that fake clock. A two-minute round plays in seconds.
 *   `setImmediate` is there for React: its scheduler takes it in node, and
 *   left real, a render a host event caused was not on the page by the runner's
 *   next press.
 * - Canvas drawing is a no-op 2D context: the contract is about messages, not
 *   pixels. Layout is happy-dom's, so every box measures zero.
 * - A press is a `pointerdown`, `pointerup` and `click` marked trusted. The
 *   page guard drops untrusted input, and in happy-dom every event is
 *   untrusted, so the mark stands in for a real finger. Nothing else is
 *   trusted, except what a game's player dispatches through `PlayerInput`.
 * - A game that a press on its first screen does not play (a route that must
 *   be typed) ships a player next to its page, `games/<id>/contract.player.ts`,
 *   whose default export is a `ContractPlayer`: it keeps playing during the session.
 *
 * A browser (Playwright) would add pixels and real layout, not protocol
 * coverage, and costs a browser download in CI; the visual check stays manual.
 */
import { BrowserErrorCaptureEnum, Window } from 'happy-dom';
import { vi } from 'vitest';
import {
  checkGameContract,
  createFakeHost,
  type ContractViolation,
  type FakeHost,
} from '@skkuverse/miniapp/testing';

export interface ContractPage {
  /** A page's `index.html`. Its `<body>` markup, scripts aside, is mounted before `load`. */
  html: string;
  /** Imports the page's entry module, which boots the game. */
  load(): Promise<unknown>;
  /** How the game is played, when presses on the title alone would not play it. */
  player?: ContractPlayer;
}

/** What a player may do to the page: the same trusted input the runner uses. */
export interface PlayerInput {
  readonly document: Document;
  /** A trusted tap (`pointerdown`, `pointerup`, `click`) on `target`, by default where the runner presses. */
  press(target?: Element | null, at?: { x: number; y: number }): void;
  /** Dispatches `event` on `target` marked trusted, as a real finger or keyboard would have sent it. */
  dispatch(target: EventTarget, event: Event): void;
}

/**
 * A game's player, for a game that a press on its first screen does not play. Each part is
 * optional; the runner presses where it always does for what is left out.
 */
export interface ContractPlayer {
  /** Begin the session from the first screen. Defaults to a press on the button of the screen on show, else on the page. */
  start?(input: PlayerInput): void;
  /** Called every step while the session lasts: tap, type, aim. */
  play?(input: PlayerInput): void;
}

export interface ContractOptions {
  /** How much page time the session plays. Defaults to a minute. */
  playMs?: number;
  /** How late the host appears after the page boots, to exercise `App.ready()`'s wait. Defaults to 300 ms. */
  hostDelayMs?: number;
}

/**
 * What the runner itself checks beyond the contract: that the script could
 * play.
 */
export type RunnerRule = 'host-found';

export interface RunnerProblem {
  rule: RunnerRule;
  detail: string;
}

export interface ContractResult {
  host: FakeHost;
  /** The contract's violations, by rule. */
  violations: ContractViolation[];
  /** Where the scripted session could not go on: a page that never found the host. */
  problems: RunnerProblem[];
}

const STEP_MS = 500;
/** How long the page may take to send `app.ready` once the host is there: its search polls every 50 ms, and every second once `App.ready()` has given up. */
const HOST_FOUND_MS = 1_000;
/** The clock and timers the page sees, faked before the page boots. */
const FAKED = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'performance', 'Date'] as const;
/** A display's frame. */
const FRAME_MS = 1000 / 60;
/** The DOM the page and the host's bootstrap reach by bare name, taken from the page's window over node's own. */
const DOM_GLOBALS = ['Event', 'CustomEvent', 'EventTarget'] as const;
/** How much page time an entry module may spend waiting on its timers before the runner gives up on it. */
const LOAD_CAP_MS = 60_000;
/** The runner's own timer, taken before the page's are faked, to let module loading go on between steps. */
const runnerSetTimeout = globalThis.setTimeout;

/**
 * The scripted session:
 *
 * 1. The page loads with no host; the host appears `hostDelayMs` after it has loaded, and the page must send
 *    `app.ready` within a second.
 * 2. The first screen is pressed, or played by the game's player, and the session plays for `playMs`.
 * 3. A second in, the app hides the page for five seconds, shows it again, and presses Android's back button once.
 *
 * Every message the page posted must parse (`checkGameContract`). A game's player (`ContractPage.player`) starts the
 * session and plays each step of it.
 */
export async function runContract(page: ContractPage, options: ContractOptions = {}): Promise<ContractResult> {
  const playMs = options.playMs ?? 60_000;
  const problems: RunnerProblem[] = [];

  vi.useFakeTimers({ toFake: [...FAKED] });
  mount(page.html);
  const player = page.player ?? {};
  const input: PlayerInput = { document, press, dispatch: trusted };
  const startSession = () => (player.start ? player.start(input) : pressFirstScreen());
  // A game declares `haptic`, so the runner's host serves the taps a page sends.
  const host = createFakeHost({ manifest: { presentation: 'game', capabilities: ['haptic'] } });
  const advance = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await host.flush();
  };

  await load(page);
  await advance(options.hostDelayMs ?? 300);
  host.install();
  await advance(HOST_FOUND_MS);
  if (!host.methods().includes('app.ready')) {
    problems.push({ rule: 'host-found', detail: `no app.ready within ${HOST_FOUND_MS} ms of the host appearing` });
    return { host, violations: checkGameContract(host.log), problems };
  }

  startSession();
  for (let played = 0; played < playMs; played += STEP_MS) {
    if (played === 1_000) {
      host.visibility(false);
      await advance(5_000);
      host.visibility(true);
      host.back();
    }
    player.play?.(input);
    await advance(STEP_MS);
  }
  return { host, violations: checkGameContract(host.log), problems };
}

/**
 * Imports the page's entry module. One that waits on a timer at its top level
 * settles only as page time passes, so while the import is pending and a page
 * timer is due, time moves on to that timer. Between steps the runner's own
 * timer lets the module loader read and transform files.
 */
async function load(page: ContractPage): Promise<void> {
  let settled = false;
  const loading = page.load();
  loading.then(
    () => (settled = true),
    () => (settled = true),
  );
  const start = Date.now();
  while (!settled) {
    await new Promise((resolve) => runnerSetTimeout(resolve, 1));
    if (settled || vi.getTimerCount() === 0) continue;
    await vi.advanceTimersToNextTimerAsync();
    if (Date.now() - start > LOAD_CAP_MS) throw new Error(`the entry module did not finish loading within ${LOAD_CAP_MS} ms of page time`);
  }
  await loading;
}

/**
 * Gives the page a window of its own (see the top of this file) with the
 * page's `<body>` markup, scripts aside, and a no-op 2D context on every canvas.
 */
function mount(html: string): void {
  const win = new Window({
    url: 'https://contract.game.skkuverse.com/',
    width: 390,
    height: 844,
    // By default happy-dom catches what a listener throws and reports it only to
    // the page's own console. Disabled, the throw reaches the runner, which ends
    // the session as a runner error with the page's stack.
    settings: { errorCapture: BrowserErrorCaptureEnum.disabled },
  });
  const scope = globalThis as unknown as Record<string, unknown>;
  const page = win as unknown as Record<string, unknown>;
  for (const key of Object.getOwnPropertyNames(win)) {
    if (!(key in globalThis) && !key.startsWith('_')) scope[key] = page[key];
  }
  for (const key of DOM_GLOBALS) scope[key] = page[key];
  scope.window = win;
  scope.document = win.document;
  scope.self = win;
  scope.requestAnimationFrame = (frame: FrameRequestCallback) => setTimeout(() => frame(performance.now()), FRAME_MS);
  scope.cancelAnimationFrame = (handle: ReturnType<typeof setTimeout>) => clearTimeout(handle);

  const document = win.document;
  const body = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? '';
  // Parsed inert in a template, so no script in it loads or runs before it is removed.
  const template = document.createElement('template');
  template.innerHTML = body;
  for (const script of template.content.querySelectorAll('script')) script.remove();
  document.body.replaceChildren(template.content);
  const lang = /<html\b[^>]*\blang=["']([^"']+)["']/i.exec(html)?.[1];
  if (lang) document.documentElement.lang = lang;
  win.HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement) {
    return stubContext(this);
  } as never;
}

/**
 * What starts a page without a player of its own: a press on the button of the screen on show, or when no screen is
 * up, a press on the page itself. The shared start screens of `@skkuverse/miniapp/game/ui` are dialogs.
 */
function pressFirstScreen(): void {
  press(document.querySelector('[role="dialog"]:not([hidden]) button'));
}

/**
 * A press where the player would make one: on `target`, by default the first
 * canvas, else the body's first element; at `at` in client px when given.
 */
function press(target?: Element | null, at?: { x: number; y: number }): void {
  const on = target ?? document.querySelector('canvas') ?? document.body.firstElementChild ?? document.body;
  const where = at ? { clientX: at.x, clientY: at.y } : {};
  for (const type of ['pointerdown', 'pointerup'] as const) {
    trusted(on, new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 1, button: 0, isPrimary: true, ...where }));
  }
  trusted(on, new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, button: 0, ...where }));
}

/** Dispatches `event` marked trusted: the page guard lets it through. */
function trusted(target: EventTarget, event: Event): void {
  Object.defineProperty(event, 'isTrusted', { value: true });
  target.dispatchEvent(event);
}

const CONTEXT_METHODS = [
  'arc', 'arcTo', 'beginPath', 'bezierCurveTo', 'clearRect', 'clip', 'closePath', 'drawImage', 'ellipse',
  'fill', 'fillRect', 'fillText', 'lineTo', 'moveTo', 'putImageData', 'quadraticCurveTo', 'rect', 'reset',
  'resetTransform', 'restore', 'rotate', 'roundRect', 'save', 'scale', 'setLineDash', 'setTransform', 'stroke',
  'strokeRect', 'strokeText', 'transform', 'translate',
] as const;

function stubContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const gradient = { addColorStop() {} };
  const context: Record<string, unknown> = {
    canvas,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createConicGradient: () => gradient,
    createPattern: () => null,
    measureText: (text: string) => ({ width: text.length * 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getLineDash: () => [],
    isPointInPath: () => false,
  };
  for (const name of CONTEXT_METHODS) context[name] = () => {};
  return context as unknown as CanvasRenderingContext2D;
}

/** Throws naming every contract rule the page broke and every place the script could not go on. */
export function assertContract(result: ContractResult): void {
  const lines = [
    ...result.violations.map((v) => `  ${v.rule} (entry ${v.index}): ${v.detail}`),
    ...result.problems.map((p) => `  ${p.rule}: ${p.detail}`),
  ];
  if (lines.length === 0) return;
  const sent = result.host.methods().join(', ');
  throw new Error(`game contract broken:\n${lines.join('\n')}\npage sent: ${sent}`);
}
