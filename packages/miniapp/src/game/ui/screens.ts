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

interface ScreenOptions {
  title: string;
  subtitle?: string;
  colors?: GameScreenColors;
  /** Where the screen is added. Defaults to `document.body`. */
  parent?: HTMLElement;
}

/** A second button, for a way out of the screen: leave the game, or open a ranking. */
export interface SecondaryAction {
  label: string;
  onPress(): void;
}

export interface StartScreenOptions extends ScreenOptions {
  startLabel: string;
  onStart(): void;
}

export interface PauseScreenOptions extends ScreenOptions {
  resumeLabel: string;
  onResume(): void;
  secondary?: SecondaryAction;
}

export interface ResultScreenOptions extends ScreenOptions {
  /** The word beside the score, such as "Score". */
  scoreLabel: string;
  restartLabel: string;
  onRestart(): void;
  secondary?: SecondaryAction;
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

/** A screen a game page shows over its canvas. It is a dialog: it takes focus when shown and gives it back when hidden. */
export interface GameScreen<Content = undefined> {
  readonly element: HTMLElement;
  /** Show the screen, with what it displays this time, and focus its primary button. */
  show(content?: Content): void;
  hide(): void;
  /** Remove the screen from the page. */
  destroy(): void;
}

/** The events a screen keeps from the page behind it: a press on a button must not also jump the game. */
const KEPT_FROM_PAGE = ['pointerdown', 'pointerup', 'keydown', 'keyup'] as const;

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

interface Built<Content> {
  screen: GameScreen<Content>;
  /** The card's body, which `render` fills with what the screen displays. */
  body: HTMLElement;
}

/**
 * One dialog: a title, a body the page fills, and one or two buttons. The three screens differ only in the text
 * around their buttons, so they share it.
 */
function build<Content>(
  kind: 'start' | 'pause' | 'result',
  options: ScreenOptions,
  primary: { label: string; onPress(): void },
  secondary: SecondaryAction | undefined,
  render: (body: HTMLElement, content: Content | undefined) => void,
): GameScreen<Content> {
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
  actions.append(main);
  if (secondary) actions.append(actionButton(secondary.label, CLASS.secondary, secondary.onPress));
  card.append(title, body, actions);
  root.append(card);
  for (const type of KEPT_FROM_PAGE) root.addEventListener(type, (event) => event.stopPropagation());
  (options.parent ?? document.body).append(root);

  let before: Element | null = null;
  return {
    element: root,
    show(content) {
      body.replaceChildren();
      if (options.subtitle) body.append(element('p', CLASS.subtitle, options.subtitle));
      render(body, content);
      if (root.hidden) before = document.activeElement;
      root.hidden = false;
      main.focus({ preventScroll: true });
    },
    hide() {
      if (root.hidden) return;
      root.hidden = true;
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
      before = null;
    },
    destroy() {
      root.remove();
    },
  };
}

/** The screen before a run: the title, what to do, and a button that starts it. */
export function createStartScreen(options: StartScreenOptions): GameScreen<StartContent> {
  return build('start', options, { label: options.startLabel, onPress: options.onStart }, undefined, (body, content) => {
    if (content?.best) body.append(element('p', CLASS.best, content.best));
  });
}

/** The screen over a paused run: a way back into it, and optionally a way out. */
export function createPauseScreen(options: PauseScreenOptions): GameScreen {
  return build('pause', options, { label: options.resumeLabel, onPress: options.onResume }, options.secondary, () => {});
}

/** The screen after a run: the score, how it compares, the run's figures, and a button for another run. */
export function createResultScreen(options: ResultScreenOptions): GameScreen<ResultContent> {
  return build('result', options, { label: options.restartLabel, onPress: options.onRestart }, options.secondary, (body, content) => {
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
