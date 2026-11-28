import { CLASS } from './classes';

/**
 * The colors a game gives its screens, any CSS color. Each one sets a custom property on the screen, so a game keeps
 * its own look without a stylesheet of its own. What it leaves out takes the design tokens' value.
 */
export interface GameScreenColors {
  /** Text on the card. */
  ink?: string;
  /** Secondary text on the card. */
  softInk?: string;
  /** The card's fill. */
  fill?: string;
  /** The primary button's fill. */
  accent?: string;
  /** Text on the primary button. */
  accentInk?: string;
  /** The dim behind the card. */
  scrim?: string;
}

/** The most secondary actions one screen draws: a card on a small phone holds the primary button and three more. */
const MAX_SECONDARY_ACTIONS = 3;

interface ScreenOptions {
  title: string;
  subtitle?: string;
  colors?: GameScreenColors;
  /** Where the screen is added. Defaults to `document.body`. */
  parent?: HTMLElement;
  /** Up to three more buttons, drawn in this order below the primary one: leave the game, switch the sound, open a ranking. More throws. */
  secondary?: readonly SecondaryAction[];
}

/** A button below the primary one, for a way out of the screen or a side trip from it. */
export interface SecondaryAction {
  label: string;
  onPress(): void;
  /**
   * Whether to draw the button, asked each time the screen is shown, and always when left out. Pass a domain's
   * `isSupported`, or `App.canClose`, so a button whose call would throw is never drawn, however late the host came.
   */
  available?(): boolean;
}

export interface StartScreenOptions extends ScreenOptions {
  startLabel: string;
  onStart(): void;
}

export interface PauseScreenOptions extends ScreenOptions {
  resumeLabel: string;
  onResume(): void;
}

export interface ResultScreenOptions extends ScreenOptions {
  /** The word beside the score, such as "Score". */
  scoreLabel: string;
  restartLabel: string;
  onRestart(): void;
}

/** What a start screen shows beside its title. Every value is text the page has already formatted. */
export interface StartContent {
  /** The best so far, such as "Best 1,240". */
  best?: string;
}

/** What a result screen shows for one run. Every value is text the page has already formatted. */
export interface ResultContent {
  score: string;
  /** A line under the score, such as "New best!" or "Best 1,240". */
  best?: string;
  /** Figures that describe the run. Shown, never submitted. */
  stats?: readonly { label: string; value: string }[];
}

/**
 * A screen a game page shows over its canvas. It is a dialog: it takes focus when shown, keeps Tab and Shift+Tab
 * inside it while it is visible, and gives focus back when it is hidden or destroyed.
 */
export interface GameScreen<Content = undefined> {
  readonly element: HTMLElement;
  /** Show the screen, with what it displays this time, and focus its primary button. */
  show(content?: Content): void;
  hide(): void;
  /**
   * Ask each secondary action's `available()` again and redraw the buttons, while the screen is visible: call it when
   * something they read has changed, such as the host connecting. A hidden screen asks again when it is shown.
   */
  refresh(): void;
  /** Remove the screen from the page. */
  destroy(): void;
}

/** The events a screen keeps from the page behind it: a press on a button must not also jump the game. */
const KEPT_FROM_PAGE = ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown', 'keyup'] as const;

/** Where the page had focus before each screen took it, so a screen that is hidden can give it back. */
const previousFocus = new WeakMap<HTMLElement, Element>();

const COLOR_PROPERTIES: Readonly<Record<keyof GameScreenColors, string>> = {
  ink: '--sv-game-ink',
  softInk: '--sv-game-soft-ink',
  fill: '--sv-game-fill',
  accent: '--sv-game-accent',
  accentInk: '--sv-game-accent-ink',
  scrim: '--sv-game-scrim',
};

let screens = 0;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function actionButton(label: string, className: string, onPress: () => void): HTMLButtonElement {
  const button = element('button', `${CLASS.button} ${className}`, label);
  button.type = 'button';
  button.addEventListener('click', onPress);
  return button;
}

/**
 * Where focus goes back to: `start`, if it is somewhere the player can use. A screen that is hidden is not, so it is
 * replaced by where the page had focus before that screen took it, and so on down to the page itself.
 */
function focusTarget(start: Element | undefined): HTMLElement | null {
  const seen = new Set<Element>();
  let at = start;
  while (at && !seen.has(at)) {
    seen.add(at);
    const screen = at.closest<HTMLElement>(`.${CLASS.screen}`);
    if (!screen?.hidden) return at instanceof HTMLElement && at.isConnected ? at : null;
    at = previousFocus.get(screen);
  }
  return null;
}

/**
 * One dialog: a title, a body the page fills, a primary button and up to three secondary ones. The three screens
 * differ only in the text around their buttons, so they share it.
 */
function build<Content>(
  kind: 'start' | 'pause' | 'result',
  options: ScreenOptions,
  primary: { label: string; onPress(): void },
  render: (body: HTMLElement, content: Content | undefined) => void,
): GameScreen<Content> {
  const secondary = options.secondary ?? [];
  if (secondary.length > MAX_SECONDARY_ACTIONS) {
    throw new RangeError(`a screen draws at most ${MAX_SECONDARY_ACTIONS} secondary actions, got ${secondary.length}`);
  }
  const id = `sv-game-${++screens}`;
  const root = element('div', CLASS.screen);
  root.dataset.kind = kind;
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', `${id}-title`);
  root.setAttribute('aria-describedby', `${id}-body`);
  for (const [name, property] of Object.entries(COLOR_PROPERTIES)) {
    const color = options.colors?.[name as keyof GameScreenColors];
    if (color !== undefined) root.style.setProperty(property, color);
  }

  const card = element('div', CLASS.card);
  const title = element('h2', CLASS.title, options.title);
  title.id = `${id}-title`;
  const body = element('div', CLASS.body);
  body.id = `${id}-body`;
  const actions = element('div', CLASS.actions);
  const main = actionButton(primary.label, CLASS.primary, primary.onPress);
  const extras = secondary.map((action) => ({ action, button: actionButton(action.label, CLASS.secondary, action.onPress) }));
  card.append(title, body, actions);
  root.append(card);
  for (const type of KEPT_FROM_PAGE) root.addEventListener(type, (event) => event.stopPropagation());
  (options.parent ?? document.body).append(root);

  // While the screen is visible, a key that nothing holds focus for (it targets the body) is the screen's, not the
  // game's, and Tab stays on the screen's buttons: the page behind it is not part of the dialog.
  const guardKeys = (event: KeyboardEvent) => {
    const { target } = event;
    if (target === document.body || target === document.documentElement) event.stopPropagation();
    if (event.key !== 'Tab') return;
    const shown = [...actions.querySelectorAll('button')];
    const edge = event.shiftKey ? shown[0] : shown.at(-1);
    if (target instanceof Node && root.contains(target) && target !== edge) return;
    event.preventDefault();
    (event.shiftKey ? shown.at(-1) : shown[0])?.focus({ preventScroll: true });
  };

  const drawActions = () => {
    const wanted = [main, ...extras.filter(({ action }) => action.available?.() ?? true).map(({ button }) => button)];
    const drawn = [...actions.children];
    if (wanted.length === drawn.length && wanted.every((button, i) => button === drawn[i])) return;
    const active = document.activeElement;
    actions.replaceChildren(...wanted);
    // QUIRK(browsers): taking a focused element out of the page drops focus to the body, even if it goes back in.
    if (active instanceof HTMLElement && active.isConnected && document.activeElement !== active) active.focus({ preventScroll: true });
  };

  const hide = () => {
    if (root.hidden) return;
    const active = document.activeElement;
    // Focus goes back only if the screen has it, or nothing does: another visible screen keeps its own.
    const holdsFocus = !active || active === document.body || root.contains(active);
    const back = focusTarget(previousFocus.get(root));
    root.hidden = true;
    document.removeEventListener('keydown', guardKeys, true);
    if (!holdsFocus) return;
    previousFocus.delete(root);
    if (back) back.focus({ preventScroll: true });
    else if (active instanceof HTMLElement && active !== document.body) active.blur();
  };

  return {
    element: root,
    show(content) {
      body.replaceChildren();
      if (options.subtitle) body.append(element('p', CLASS.subtitle, options.subtitle));
      render(body, content);
      drawActions();
      if (root.hidden) {
        const active = document.activeElement;
        if (active && active !== document.body) previousFocus.set(root, active);
        else previousFocus.delete(root);
        document.addEventListener('keydown', guardKeys, true);
      }
      root.hidden = false;
      main.focus({ preventScroll: true });
    },
    hide,
    refresh() {
      if (root.hidden) return;
      drawActions();
      if (!root.contains(document.activeElement)) main.focus({ preventScroll: true });
    },
    destroy() {
      hide();
      root.remove();
    },
  };
}

/** The screen before a run: the title, what to do, and a button that starts it. */
export function createStartScreen(options: StartScreenOptions): GameScreen<StartContent> {
  return build('start', options, { label: options.startLabel, onPress: options.onStart }, (body, content) => {
    if (content?.best) body.append(element('p', CLASS.best, content.best));
  });
}

/** The screen over a paused run: a way back into it, and optionally ways out. */
export function createPauseScreen(options: PauseScreenOptions): GameScreen {
  return build('pause', options, { label: options.resumeLabel, onPress: options.onResume }, () => {});
}

/** The screen after a run: the score, how it compares, the run's figures, and a button for another run. */
export function createResultScreen(options: ResultScreenOptions): GameScreen<ResultContent> {
  return build('result', options, { label: options.restartLabel, onPress: options.onRestart }, (body, content) => {
    if (!content) return;
    const score = element('p', CLASS.score);
    score.append(element('span', CLASS.scoreLabel, options.scoreLabel), element('span', CLASS.scoreValue, content.score));
    body.append(score);
    if (content.best) body.append(element('p', CLASS.best, content.best));
    if (content.stats && content.stats.length > 0) {
      const list = element('dl', CLASS.stats);
      for (const { label, value } of content.stats) {
        const row = document.createElement('div');
        row.append(element('dt', '', label), element('dd', '', value));
        list.append(row);
      }
      body.append(list);
    }
  });
}
