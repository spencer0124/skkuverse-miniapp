// @vitest-environment happy-dom
import { SdsColors, SdsRadius, SdsSpacing, SdsTypo } from '@skkuverse/tokens';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPauseScreen,
  createResultScreen,
  createRewardedOfferScreen,
  createStartScreen,
  type GameScreen,
  type RewardedOfferOptions,
} from '../src/game/ui';
import { CLASS } from '../src/game/ui/classes';
import { gameUiCss } from '../src/game/ui/css';

let screens: GameScreen<unknown>[];

beforeEach(() => {
  document.body.replaceChildren();
  screens = [];
});

afterEach(() => {
  for (const screen of screens) screen.destroy();
});

/** Track a screen so the next case starts from an empty page. */
function track<S extends GameScreen<unknown>>(screen: S): S {
  screens.push(screen);
  return screen;
}

const START = { title: 'Wave run', subtitle: 'Tap to jump, hold to duck', startLabel: 'Start' };

const query = <T extends Element>(root: ParentNode, selector: string) => root.querySelector<T>(selector);
const buttons = (screen: GameScreen<unknown>) => [...screen.element.querySelectorAll('button')];

describe('a screen', () => {
  it('is added hidden, shows its text, and takes the page it is given', () => {
    const parent = document.createElement('main');
    document.body.append(parent);
    const onStart = vi.fn();
    const start = track(createStartScreen({ ...START, onStart, parent }));
    expect(start.element.parentElement).toBe(parent);
    expect(start.element.hidden).toBe(true);
    expect(query(start.element, 'h2')!.textContent).toBe('Wave run');
    start.show();
    expect(start.element.hidden).toBe(false);
    expect(start.element.textContent).toContain('Tap to jump, hold to duck');
  });

  it('is a modal dialog named by its title and described by its body, with an id of its own', () => {
    const first = track(createStartScreen({ ...START, onStart: vi.fn() }));
    const second = track(createPauseScreen({ title: 'Paused', resumeLabel: 'Resume', onResume: vi.fn() }));
    for (const screen of [first, second]) {
      const root = screen.element;
      expect(root.getAttribute('role')).toBe('dialog');
      expect(root.getAttribute('aria-modal')).toBe('true');
      const title = document.getElementById(root.getAttribute('aria-labelledby')!);
      expect(title?.tagName).toBe('H2');
      expect(root.contains(title)).toBe(true);
      expect(root.contains(document.getElementById(root.getAttribute('aria-describedby')!))).toBe(true);
    }
    expect(first.element.getAttribute('aria-labelledby')).not.toBe(second.element.getAttribute('aria-labelledby'));
  });

  it('focuses its primary button when shown, and gives focus back when hidden', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const screen = track(createPauseScreen({ title: 'Paused', resumeLabel: 'Resume', onResume: vi.fn() }));
    screen.show();
    expect(document.activeElement).toBe(buttons(screen)[0]);
    screen.show();
    screen.hide();
    expect(screen.element.hidden).toBe(true);
    expect(document.activeElement).toBe(opener);
    expect(() => screen.hide()).not.toThrow();
  });

  it('draws what it is given as text, never as markup', () => {
    const hostile = '<img src=x onerror="globalThis.pwned = 1">';
    const result = track(
      createResultScreen({ title: hostile, scoreLabel: hostile, restartLabel: hostile, onRestart: vi.fn() }),
    );
    result.show({
      score: hostile,
      best: hostile,
      stats: [{ label: hostile, value: hostile }],
    });
    expect(result.element.querySelector('img')).toBeNull();
    expect(result.element.textContent).toContain(hostile);
  });

  it('keeps a press from reaching the page behind it, so a button does not also jump the game', () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    const reached = vi.fn();
    const PRESSES = ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown', 'keyup'];
    for (const type of PRESSES) stage.addEventListener(type, reached);
    const onStart = vi.fn();
    const start = track(createStartScreen({ ...START, onStart, parent: stage }));
    start.show();
    const button = buttons(start)[0]!;
    for (const type of PRESSES) button.dispatchEvent(new Event(type, { bubbles: true }));
    button.click();
    expect(reached).not.toHaveBeenCalled();
    expect(onStart).toHaveBeenCalledTimes(2);
  });

  it('sets the colors a game gives as custom properties, and none it does not', () => {
    const plain = track(createPauseScreen({ title: 'Paused', resumeLabel: 'Resume', onResume: vi.fn() }));
    expect(plain.element.getAttribute('style')).toBeNull();
    const themed = track(
      createPauseScreen({
        title: 'Paused',
        resumeLabel: 'Resume',
        onResume: vi.fn(),
        colors: { ink: '#073e32', softInk: '#3c5a52', fill: 'rgba(255, 255, 255, 0.94)', accent: '#073e32', accentInk: '#fff', scrim: 'rgba(0, 0, 0, 0.2)' },
      }),
    );
    const style = themed.element.style;
    expect(style.getPropertyValue('--sv-game-ink')).toBe('#073e32');
    expect(style.getPropertyValue('--sv-game-soft-ink')).toBe('#3c5a52');
    expect(style.getPropertyValue('--sv-game-fill')).toBe('rgba(255, 255, 255, 0.94)');
    expect(style.getPropertyValue('--sv-game-accent')).toBe('#073e32');
    expect(style.getPropertyValue('--sv-game-accent-ink')).toBe('#fff');
    expect(style.getPropertyValue('--sv-game-scrim')).toBe('rgba(0, 0, 0, 0.2)');
  });

  it('removes itself from the page when destroyed', () => {
    const screen = createStartScreen({ ...START, onStart: vi.fn() });
    screen.show();
    screen.destroy();
    expect(document.body.contains(screen.element)).toBe(false);
  });
});

describe('refresh', () => {
  function leavable() {
    let ready = false;
    const pause = track(
      createPauseScreen({
        title: 'Paused',
        resumeLabel: 'Resume',
        onResume: vi.fn(),
        secondary: [{ label: 'Leave', onPress: vi.fn(), available: () => ready }],
      }),
    );
    return { pause, ready: (value: boolean) => (ready = value) };
  }

  it('draws a button that became available while the screen is visible, and keeps focus where it was', () => {
    const { pause, ready } = leavable();
    pause.show();
    expect(buttons(pause).map((b) => b.textContent)).toEqual(['Resume']);
    ready(true);
    pause.refresh();
    expect(buttons(pause).map((b) => b.textContent)).toEqual(['Resume', 'Leave']);
    expect(document.activeElement).toBe(buttons(pause)[0]);
  });

  it('drops a button that stopped being available, and moves focus off it to the primary button', () => {
    const { pause, ready } = leavable();
    ready(true);
    pause.show();
    buttons(pause)[1]!.focus();
    ready(false);
    pause.refresh();
    expect(buttons(pause).map((b) => b.textContent)).toEqual(['Resume']);
    expect(document.activeElement).toBe(buttons(pause)[0]);
  });

  it('does nothing while the screen is hidden, which asks again when it is shown', () => {
    const { pause, ready } = leavable();
    ready(true);
    pause.refresh();
    expect(buttons(pause)).toHaveLength(0);
    pause.show();
    expect(buttons(pause).map((b) => b.textContent)).toEqual(['Resume', 'Leave']);
  });
});

const key = (type: string, init: KeyboardEventInit = {}) => new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init });

describe('focus', () => {
  const three = () =>
    track(
      createPauseScreen({
        title: 'Paused',
        resumeLabel: 'Resume',
        onResume: vi.fn(),
        secondary: [
          { label: 'Leave', onPress: vi.fn() },
          { label: 'Sound', onPress: vi.fn() },
        ],
      }),
    );

  it('stays inside a visible screen: Tab from its last button goes to its first, Shift+Tab from its first to its last', () => {
    const screen = three();
    screen.show();
    const [first, middle, last] = buttons(screen);
    last!.focus();
    const forward = key('keydown', { key: 'Tab' });
    last!.dispatchEvent(forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    const backward = key('keydown', { key: 'Tab', shiftKey: true });
    first!.dispatchEvent(backward);
    expect(backward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    middle!.focus();
    for (const init of [{}, { shiftKey: true }]) {
      const between = key('keydown', { key: 'Tab', ...init });
      middle!.dispatchEvent(between);
      expect(between.defaultPrevented).toBe(false);
    }
    expect(document.activeElement).toBe(middle);
  });

  it('pulls focus back in when Tab starts from outside the screen, on the body or on the page behind it', () => {
    const behind = document.createElement('button');
    document.body.append(behind);
    const screen = three();
    screen.show();
    const [first, , last] = buttons(screen);

    (document.activeElement as HTMLElement).blur();
    const fromBody = key('keydown', { key: 'Tab' });
    document.body.dispatchEvent(fromBody);
    expect(fromBody.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    behind.focus();
    const fromBehind = key('keydown', { key: 'Tab', shiftKey: true });
    behind.dispatchEvent(fromBehind);
    expect(fromBehind.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
  });

  it('traps nothing once hidden', () => {
    const screen = three();
    screen.show();
    screen.hide();
    const behind = document.createElement('button');
    document.body.append(behind);
    behind.focus();
    const tab = key('keydown', { key: 'Tab' });
    behind.dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(behind);
  });

  it('keeps a keydown that targets the body from the game while a screen is visible, and only then', () => {
    const reached = vi.fn();
    window.addEventListener('keydown', reached);
    try {
      const screen = three();
      document.body.dispatchEvent(key('keydown', { key: ' ' }));
      expect(reached).toHaveBeenCalledTimes(1);
      screen.show();
      document.body.dispatchEvent(key('keydown', { key: ' ' }));
      document.body.dispatchEvent(key('keydown', { key: 'Tab' }));
      expect(reached).toHaveBeenCalledTimes(1);
      screen.hide();
      document.body.dispatchEvent(key('keydown', { key: ' ' }));
      expect(reached).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener('keydown', reached);
    }
  });

  it('gives focus back when a visible screen is destroyed, as hide() does, and leaves it alone when the screen was hidden', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const screen = three();
    screen.show();
    expect(document.activeElement).toBe(buttons(screen)[0]);
    screen.destroy();
    expect(document.activeElement).toBe(opener);

    const other = document.createElement('input');
    document.body.append(other);
    other.focus();
    const hidden = three();
    hidden.destroy();
    expect(document.activeElement).toBe(other);
  });

  it('stops trapping a screen that is destroyed while visible', () => {
    const reached = vi.fn();
    window.addEventListener('keydown', reached);
    try {
      const screen = three();
      screen.show();
      screen.destroy();
      document.body.dispatchEvent(key('keydown', { key: ' ' }));
      expect(reached).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('keydown', reached);
    }
  });

  it('does not give focus to a screen that is hidden: it falls back to where the page had it before any screen', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const start = track(createStartScreen({ ...START, onStart: vi.fn() }));
    const pause = three();
    start.show();
    pause.show();
    start.hide();
    expect(document.activeElement).toBe(buttons(pause)[0]);
    pause.hide();
    expect(start.element.hidden).toBe(true);
    expect(document.activeElement).toBe(opener);
  });

  it('falls back to the body when the page had no focus before any screen', () => {
    (document.activeElement as HTMLElement).blur();
    const start = track(createStartScreen({ ...START, onStart: vi.fn() }));
    const pause = three();
    start.show();
    pause.show();
    start.hide();
    pause.hide();
    expect(document.activeElement).toBe(document.body);
  });

  it('forgets where the page had focus the last time a screen was shown, when it is shown again with none', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const start = track(createStartScreen({ ...START, onStart: vi.fn() }));
    const pause = three();
    start.show();
    pause.show();
    start.hide();
    pause.hide();
    expect(document.activeElement).toBe(opener);

    (document.activeElement as HTMLElement).blur();
    start.show();
    pause.show();
    start.hide();
    pause.hide();
    expect(document.activeElement).toBe(document.body);
  });

  it('leaves focus where another visible screen holds it when a screen is hidden', () => {
    const start = track(createStartScreen({ ...START, onStart: vi.fn() }));
    const pause = three();
    start.show();
    pause.show();
    start.hide();
    expect(document.activeElement).toBe(buttons(pause)[0]);
    expect(pause.element.hidden).toBe(false);
  });

  it('returns focus to the screen under the one that is hidden, when that one is still visible', () => {
    const start = track(createStartScreen({ ...START, onStart: vi.fn() }));
    const pause = three();
    start.show();
    pause.show();
    pause.hide();
    expect(document.activeElement).toBe(buttons(start)[0]);
  });
});

describe('the start screen', () => {
  it('shows the best beside the title when the page has one, and calls back on its button', () => {
    const onStart = vi.fn();
    const start = createStartScreen({ ...START, onStart });
    screens.push(start);
    start.show({ best: 'Best 1,240' });
    expect(query(start.element, `.${CLASS.best}`)!.textContent).toBe('Best 1,240');
    expect(buttons(start).map((b) => b.textContent)).toEqual(['Start']);
    buttons(start)[0]!.click();
    expect(onStart).toHaveBeenCalledTimes(1);
    start.show();
    expect(query(start.element, `.${CLASS.best}`)).toBeNull();
  });

  it('needs no subtitle', () => {
    const start = createStartScreen({ title: 'Wave run', startLabel: 'Start', onStart: vi.fn() });
    screens.push(start);
    start.show();
    expect(query(start.element, `.${CLASS.subtitle}`)).toBeNull();
  });
});

describe('the pause screen', () => {
  it('resumes on its primary button and offers its secondary actions below it, in the order given', () => {
    const onResume = vi.fn();
    const presses: string[] = [];
    const pause = createPauseScreen({
      title: 'Paused',
      resumeLabel: 'Resume',
      onResume,
      secondary: ['Leave', 'Sound', 'Ranking'].map((label) => ({ label, onPress: () => presses.push(label) })),
    });
    screens.push(pause);
    pause.show();
    const all = buttons(pause);
    expect(all.map((b) => b.textContent)).toEqual(['Resume', 'Leave', 'Sound', 'Ranking']);
    expect(all[0]!.className).toContain(CLASS.primary);
    for (const button of all.slice(1)) expect(button.className).toContain(CLASS.secondary);
    for (const button of all.slice(1).reverse()) button.click();
    expect(presses).toEqual(['Ranking', 'Sound', 'Leave']);
    expect(onResume).not.toHaveBeenCalled();
    all[0]!.click();
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it('has one button without a secondary action', () => {
    const pause = createPauseScreen({ title: 'Paused', resumeLabel: 'Resume', onResume: vi.fn() });
    screens.push(pause);
    pause.show();
    expect(buttons(pause)).toHaveLength(1);
  });
});

describe('secondary actions', () => {
  const ACTIONS = (n: number) => Array.from({ length: n }, (_, i) => ({ label: `Action ${i + 1}`, onPress: vi.fn() }));
  const MADE: Record<string, (secondary: ReturnType<typeof ACTIONS>) => GameScreen<unknown>> = {
    start: (secondary) => createStartScreen({ ...START, onStart: vi.fn(), secondary }) as GameScreen<unknown>,
    pause: (secondary) => createPauseScreen({ title: 'Paused', resumeLabel: 'Resume', onResume: vi.fn(), secondary }) as GameScreen<unknown>,
    result: (secondary) =>
      createResultScreen({ title: 'Over', scoreLabel: 'Score', restartLabel: 'Again', onRestart: vi.fn(), secondary }) as GameScreen<unknown>,
  };

  it.each(Object.keys(MADE))('go below the primary button of the %s screen too', (kind) => {
    const screen = track(MADE[kind]!(ACTIONS(2)));
    screen.show({ score: '1' });
    expect(buttons(screen).slice(1).map((b) => b.textContent)).toEqual(['Action 1', 'Action 2']);
  });

  it.each(Object.keys(MADE))('are at most three on the %s screen: a fourth throws before anything is drawn', (kind) => {
    expect(() => MADE[kind]!(ACTIONS(3))).not.toThrow();
    document.body.replaceChildren();
    expect(() => MADE[kind]!(ACTIONS(4))).toThrow(RangeError);
    expect(document.body.children).toHaveLength(0);
  });

  it('are drawn only while their available() says so, asked each time the screen is shown', () => {
    let leavable = false;
    const onLeave = vi.fn();
    const pause = track(
      createPauseScreen({
        title: 'Paused',
        resumeLabel: 'Resume',
        onResume: vi.fn(),
        secondary: [
          { label: 'Leave', onPress: onLeave, available: () => leavable },
          { label: 'Sound', onPress: vi.fn() },
        ],
      }),
    );
    pause.show();
    expect(buttons(pause).map((b) => b.textContent)).toEqual(['Resume', 'Sound']);
    pause.hide();
    leavable = true;
    pause.show();
    expect(buttons(pause).map((b) => b.textContent)).toEqual(['Resume', 'Leave', 'Sound']);
    buttons(pause)[1]!.click();
    expect(onLeave).toHaveBeenCalledTimes(1);
    pause.hide();
    leavable = false;
    pause.show();
    expect(buttons(pause).map((b) => b.textContent)).toEqual(['Resume', 'Sound']);
  });
});

describe('the result screen', () => {
  const OPTIONS = { title: 'Game over', scoreLabel: 'Score', restartLabel: 'Play again' };

  it('shows the score, the best and the run’s figures, and reads as a list of labelled values', () => {
    const onRestart = vi.fn();
    const result = createResultScreen({ ...OPTIONS, onRestart });
    screens.push(result);
    result.show({
      score: '1,234',
      best: 'New best!',
      stats: [
        { label: 'Time', value: '0:42' },
        { label: 'Jumps', value: '31' },
      ],
    });
    const root = result.element;
    expect(query(root, `.${CLASS.scoreLabel}`)!.textContent).toBe('Score');
    expect(query(root, `.${CLASS.scoreValue}`)!.textContent).toBe('1,234');
    expect(query(root, `.${CLASS.best}`)!.textContent).toBe('New best!');
    expect([...root.querySelectorAll('dl > div')].map((row) => [row.querySelector('dt')!.textContent, row.querySelector('dd')!.textContent])).toEqual([
      ['Time', '0:42'],
      ['Jumps', '31'],
    ]);
    // The dialog's description holds the score, so a screen reader reads it with the title.
    expect(document.getElementById(root.getAttribute('aria-describedby')!)!.textContent).toContain('1,234');
    buttons(result)[0]!.click();
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

  it('shows the next run in place of the last, and drops what the next run has no value for', () => {
    const result = createResultScreen({ ...OPTIONS, onRestart: vi.fn() });
    screens.push(result);
    result.show({ score: '10', best: 'Best 99', stats: [{ label: 'Time', value: '0:10' }] });
    result.hide();
    result.show({ score: '20' });
    const root = result.element;
    expect(root.querySelectorAll(`.${CLASS.scoreValue}`)).toHaveLength(1);
    expect(query(root, `.${CLASS.scoreValue}`)!.textContent).toBe('20');
    expect(query(root, `.${CLASS.best}`)).toBeNull();
    expect(query(root, 'dl')).toBeNull();
  });

  it('draws no list for no figures', () => {
    const result = createResultScreen({ ...OPTIONS, onRestart: vi.fn() });
    screens.push(result);
    result.show({ score: '5', stats: [] });
    expect(query(result.element, 'dl')).toBeNull();
  });
});

describe('the rewarded offer', () => {
  /** An offer whose ad is ready until `ready.value` says otherwise. */
  function offer(options: Partial<RewardedOfferOptions> = {}, ready = { value: true }) {
    const onWatch = vi.fn();
    const onDecline = vi.fn();
    const screen = track(
      createRewardedOfferScreen({
        title: 'Keep going?',
        reward: 'Watch a short ad to continue from where you crashed.',
        watchLabel: 'Watch an ad',
        declineLabel: 'No thanks',
        unavailableLabel: 'No ad is ready right now.',
        available: () => ready.value,
        onWatch,
        onDecline,
        ...options,
      }),
    );
    return { screen, onWatch, onDecline, ready };
  }
  const hint = (screen: GameScreen) => query<HTMLElement>(screen.element, `.${CLASS.hint}`)!;

  it('says the reward in plain words before the player presses anything, in the body the dialog is described by', () => {
    const { screen } = offer();
    screen.show();

    const reward = query<HTMLElement>(screen.element, `.${CLASS.reward}`)!;
    expect(reward.textContent).toBe('Watch a short ad to continue from where you crashed.');
    expect(document.getElementById(screen.element.getAttribute('aria-describedby')!)!.contains(reward)).toBe(true);
    expect(query(screen.element, 'h2')!.textContent).toBe('Keep going?');
    expect(screen.element.dataset.kind).toBe('offer');
  });

  it('has a watch button first and a decline button below it, and calls back on each press', () => {
    const { screen, onWatch, onDecline } = offer();
    screen.show();
    const [watch, decline] = buttons(screen);

    expect(buttons(screen).map((b) => b.textContent)).toEqual(['Watch an ad', 'No thanks']);
    expect(watch!.className).toContain(CLASS.primary);
    expect(decline!.className).toContain(CLASS.secondary);
    expect(onWatch).not.toHaveBeenCalled();
    expect(onDecline).not.toHaveBeenCalled();

    decline!.click();
    expect(onDecline).toHaveBeenCalledTimes(1);
    expect(onWatch).not.toHaveBeenCalled();
    watch!.click();
    expect(onWatch).toHaveBeenCalledTimes(1);
  });

  it('never plays an ad by itself: nothing calls onWatch when it is shown, refreshed or left alone', () => {
    vi.useFakeTimers();
    try {
      const { screen, onWatch, ready } = offer();
      screen.show();
      screen.refresh();
      ready.value = false;
      screen.refresh();
      ready.value = true;
      screen.refresh();
      vi.advanceTimersByTime(10 * 60_000);
      screen.hide();
      screen.show();
      expect(onWatch).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('is off while no ad is ready: the watch button is disabled, the screen says why, and the decline stays on', () => {
    const { screen, onWatch, onDecline } = offer({}, { value: false });
    screen.show();
    const [watch, decline] = buttons(screen);

    expect(watch!.disabled).toBe(true);
    expect(decline!.disabled).toBe(false);
    expect(hint(screen).textContent).toBe('No ad is ready right now.');
    watch!.click();
    expect(onWatch).not.toHaveBeenCalled();
    decline!.click();
    expect(onDecline).toHaveBeenCalledTimes(1);
  });

  it('is on, with no complaint, while an ad is ready', () => {
    const { screen } = offer();
    screen.show();

    expect(buttons(screen)[0]!.disabled).toBe(false);
    expect(hint(screen).textContent).toBe('');
  });

  it('announces the no-ad hint politely, from a live region that is on the page before it says anything', () => {
    const { screen, ready } = offer();
    screen.show();
    const region = hint(screen);
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(region.textContent).toBe('');

    ready.value = false;
    screen.refresh();
    expect(hint(screen)).toBe(region);
    expect(region.textContent).toBe('No ad is ready right now.');

    ready.value = true;
    screen.refresh();
    expect(hint(screen)).toBe(region);
    expect(region.textContent).toBe('');
  });

  it('turns on when an ad becomes ready and off when it stops, on refresh()', () => {
    const { screen, onWatch, ready } = offer({}, { value: false });
    screen.show();
    const [watch] = buttons(screen);
    expect(watch!.disabled).toBe(true);

    ready.value = true;
    screen.refresh();
    expect(watch!.disabled).toBe(false);
    expect(hint(screen).textContent).toBe('');
    watch!.click();
    expect(onWatch).toHaveBeenCalledTimes(1);

    ready.value = false;
    screen.refresh();
    expect(watch!.disabled).toBe(true);
    expect(hint(screen).textContent).toBe('No ad is ready right now.');
  });

  it('asks available() again each time it is shown', () => {
    const { screen, ready } = offer();
    screen.show();
    screen.hide();
    ready.value = false;
    screen.show();

    expect(buttons(screen)[0]!.disabled).toBe(true);
  });

  it('focuses the watch button when an ad is ready, and the decline button when none is', () => {
    const ready = offer();
    ready.screen.show();
    expect(document.activeElement).toBe(buttons(ready.screen)[0]);

    const none = offer({}, { value: false });
    none.screen.show();
    expect(document.activeElement).toBe(buttons(none.screen)[1]);
  });

  it('moves focus off the watch button to the decline button when the ad goes away under it', () => {
    const { screen, ready } = offer();
    screen.show();
    expect(document.activeElement).toBe(buttons(screen)[0]);

    ready.value = false;
    screen.refresh();

    expect(document.activeElement).toBe(buttons(screen)[1]);
  });

  it('keeps Tab on the buttons the player can press while the watch button is off', () => {
    const { screen } = offer({}, { value: false });
    screen.show();
    const decline = buttons(screen)[1]!;
    decline.focus();

    for (const init of [{}, { shiftKey: true }]) {
      const tab = key('keydown', { key: 'Tab', ...init });
      decline.dispatchEvent(tab);
      expect(tab.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(decline);
    }
  });

  it('asks for one ad on a double press: the watch button is off after a press, until the screen is shown again', () => {
    const { screen, onWatch } = offer();
    screen.show();
    const [watch] = buttons(screen);

    watch!.click();
    watch!.click();
    expect(onWatch).toHaveBeenCalledTimes(1);
    expect(watch!.disabled).toBe(true);

    screen.hide();
    screen.show();
    expect(watch!.disabled).toBe(false);
    watch!.click();
    expect(onWatch).toHaveBeenCalledTimes(2);
  });

  it('keeps the watch button off across refresh(): the availability that changes while an ad runs never lets a second tap through', () => {
    const { screen, onWatch, ready } = offer();
    screen.show();
    const [watch] = buttons(screen);
    watch!.click();

    // The app says the ad started showing, then that the next one has loaded, and the page refreshes at each.
    ready.value = false;
    screen.refresh();
    ready.value = true;
    screen.refresh();
    screen.refresh();

    expect(watch!.disabled).toBe(true);
    watch!.click();
    expect(onWatch).toHaveBeenCalledTimes(1);
    expect(hint(screen).textContent).toBe('');
  });

  it('keeps the watch button off after a press when no ad is ready on the refresh that follows', () => {
    const { screen, ready } = offer();
    screen.show();
    buttons(screen)[0]!.click();
    ready.value = false;

    screen.refresh();

    expect(buttons(screen)[0]!.disabled).toBe(true);
  });

  it('refuses an empty reward, or one of spaces, before anything is drawn: an offer must say what the player gets', () => {
    for (const reward of ['', '   ', '\n\t']) {
      expect(() => offer({ reward })).toThrow(RangeError);
    }
    expect(document.body.children).toHaveLength(0);
  });

  it('draws the reward and the labels as text, never as markup', () => {
    const hostile = '<img src=x onerror="globalThis.pwned = 1">';
    const { screen } = offer({ title: hostile, reward: hostile, watchLabel: hostile, declineLabel: hostile, unavailableLabel: hostile });
    screen.show();

    expect(screen.element.querySelector('img')).toBeNull();
    expect(screen.element.textContent).toContain(hostile);
  });

  it('keeps a press from reaching the page behind it', () => {
    const stage = document.createElement('div');
    document.body.append(stage);
    const reached = vi.fn();
    for (const type of ['pointerdown', 'click', 'keydown']) stage.addEventListener(type, reached);
    const { screen } = offer({ parent: stage });
    screen.show();

    for (const button of buttons(screen)) for (const type of ['pointerdown', 'click', 'keydown']) button.dispatchEvent(new Event(type, { bubbles: true }));

    expect(reached).not.toHaveBeenCalled();
  });

  it('is a dialog like the other screens, and takes the colors a game gives', () => {
    const { screen } = offer({ colors: { accent: '#073e32' } });

    expect(screen.element.getAttribute('role')).toBe('dialog');
    expect(screen.element.getAttribute('aria-modal')).toBe('true');
    expect(screen.element.style.getPropertyValue('--sv-game-accent')).toBe('#073e32');
  });
});

describe('the stylesheet', () => {
  const css = gameUiCss();
  const withoutMotionQuery = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*\n\}\n$/, '');

  it('has a rule for every class the screens put on the page', () => {
    for (const [name, className] of Object.entries(CLASS)) expect(css, name).toContain(`.${className}`);
    expect(css).toMatch(new RegExp(`\\.${CLASS.screen}\\[hidden\\] \\{\\s*display: none;`));
  });

  it('reads its sizes, radius, text styles and colors from the design tokens', () => {
    expect(css).toContain(`border-radius: ${SdsRadius.xl}px`);
    expect(css).toContain(`padding: ${SdsSpacing.xl}px ${SdsSpacing.lg}px ${SdsSpacing.lg}px`);
    expect(css).toContain(`font-size: ${SdsTypo.t3.fontSize}px; line-height: ${SdsTypo.t3.lineHeight}px`);
    expect(css).toContain(`var(--sv-game-accent, ${SdsColors.brandDark})`);
    expect(css).toContain(`var(--sv-game-scrim, ${SdsColors.scrim})`);
  });

  it('moves only where the page does not ask for reduced motion', () => {
    expect(css).toContain('@media (prefers-reduced-motion: no-preference)');
    expect(withoutMotionQuery).not.toMatch(/animation|transition|transform|@keyframes/);
  });

  it('sits above anything a page can stack over it: the largest z-index', () => {
    expect(css).toMatch(new RegExp(`\\.${CLASS.screen} \\{[^}]*z-index: 2147483647;`));
  });

  it('draws the secondary button from the game’s ink colors, so it suits a dark card as a light one', () => {
    const rule = css.match(new RegExp(`\\.${CLASS.secondary} \\{[^}]*\\}`))![0];
    expect(rule).toContain('var(--sv-game-ink,');
    expect(css).toMatch(new RegExp(`@supports[^{]*color-mix[^{]*\\{\\s*\\.${CLASS.secondary} \\{[^}]*var\\(--sv-game-ink,`));
    expect(css).not.toContain(SdsColors.grey100);
  });

  it('greys a disabled button and keeps it from reacting to a press', () => {
    expect(css).toMatch(new RegExp(`\\.${CLASS.button}:disabled \\{[^}]*opacity`));
    expect(css).toContain(`.${CLASS.button}:not(:disabled):active`);
  });

  it('takes the gap away from an empty offer hint, which stays on the page as a live region', () => {
    expect(css).toMatch(new RegExp(`\\.${CLASS.reward} \\+ \\.${CLASS.hint}:empty \\{\\s*margin-top: 0;`));
  });

  it('loads nothing: the game headers allow only its own files, and no inline data', () => {
    expect(css).not.toMatch(/@import|url\(|data:|@font-face|expression\(/);
  });

  it('keeps clear of the host’s bar and the safe area, and sets a touch target', () => {
    for (const edge of ['top', 'right', 'bottom', 'left']) expect(css).toContain(`var(--sv-inset-${edge}, 0px)`);
    expect(css).toContain('min-height: 48px');
  });
});
