import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootGame, type GameClient } from '../src/game';
import { type GameOver, type Viewport } from '../src/protocol';
import {
  assertGameContract,
  BOUND_FIXTURES,
  checkGameContract,
  createFakeHost,
  GameContractError,
  type ContractEntry,
} from '../src/testing';

const VIEWPORT: Viewport = {
  safeArea: { top: 47, bottom: 34, left: 0, right: 0 },
  contentSafeArea: { top: 44, bottom: 0, left: 0, right: 0 },
  chrome: 'glass',
};
const RESULT: GameOver = { score: 120, ticks: 600, hit: 'bus', revives: 0, revivesLeft: 2 };

type Page = EventTarget & Record<string, unknown>;
let win: Page;
let clients: GameClient[];

beforeEach(() => {
  // No document: the fake host records the CSS variables itself.
  win = new EventTarget() as Page;
  clients = [];
  vi.stubGlobal('window', win);
});

afterEach(() => {
  for (const client of clients) client.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function boot(handlers: Partial<Parameters<typeof bootGame>[0]> = {}) {
  const client = bootGame({ onInit: () => {}, ...handlers });
  clients.push(client);
  return client;
}

/** A page posting by hand, the way G2 forbids: for the violations bootGame never makes. */
const post = (message: unknown) =>
  (win.ReactNativeWebView as { postMessage(s: string): void }).postMessage(JSON.stringify(message));

describe('createFakeHost', () => {
  it('runs the real bootstrap: the host object, the grants and the CSS variables', () => {
    const host = createFakeHost({ viewport: VIEWPORT, capabilities: ['haptic', 'share'], unsupported: ['share'] });
    host.install();
    const sk = win.skkuverse as { protocol: number; presentation: string; capabilities: Record<string, string> };
    expect(sk.protocol).toBe(3);
    expect(sk.presentation).toBe('game');
    expect(sk.capabilities).toMatchObject({ haptic: 'granted', share: 'unsupported', link: 'not_declared' });
    expect(() => {
      win.skkuverse = {};
    }).toThrow(TypeError);
    expect(host.cssVar('--sv-inset-top')).toBe('91px');
  });

  it('answers game.ready with game.init and completes a run that keeps the contract', async () => {
    const host = createFakeHost({ init: { hi: 300, sound: false } });
    host.install();
    const onInit = vi.fn();
    const client = boot({ onInit });
    await host.flush();
    expect(onInit).toHaveBeenCalledWith({ hi: 300, sound: false });
    client.start();
    client.phase('running');
    client.over(RESULT);
    expect(host.methods()).toEqual(['app.ready', 'game.ready', 'game.start', 'game.phase', 'game.over']);
    expect(checkGameContract(host.log)).toEqual([]);
    expect(() => assertGameContract(host.log)).not.toThrow();
  });

  it('completes the handshake when it arrives after the page booted', async () => {
    vi.useFakeTimers();
    const host = createFakeHost();
    const onInit = vi.fn();
    boot({ onInit });
    vi.advanceTimersByTime(500);
    host.install();
    vi.advanceTimersByTime(50);
    await host.flush();
    expect(host.methods()).toEqual(['app.ready', 'game.ready']);
    expect(onInit).toHaveBeenCalledTimes(1);
  });

  it('drives the page with host events', async () => {
    const host = createFakeHost({ init: false });
    host.install();
    const calls: string[] = [];
    boot({
      onPause: () => calls.push('pause'),
      onSound: (on) => calls.push(`sound:${on}`),
      onReset: () => calls.push('reset'),
    });
    host.init();
    host.pause();
    host.sound(false);
    host.reset();
    expect(calls).toEqual(['pause', 'sound:false', 'reset']);
  });

  it('refuses to send before it is installed', () => {
    expect(() => createFakeHost().pause()).toThrow(/before the fake host was installed/);
  });
});

describe('the contract', () => {
  const rules = (log: readonly ContractEntry[]) => checkGameContract(log).map((v) => v.rule);

  it('allows a run after a restart, and a haptic tap', async () => {
    const host = createFakeHost({ capabilities: ['haptic'] });
    host.install();
    const client = boot();
    await host.flush();
    client.start();
    client.haptic('light');
    client.over(RESULT);
    host.restart();
    client.start();
    client.over(RESULT);
    expect(host.methods()).toEqual(['app.ready', 'game.ready', 'game.start', 'haptic.impact', 'game.over', 'game.start', 'game.over']);
    expect(rules(host.log)).toEqual([]);
  });

  it('fails a page that reports over twice in one run, and names the rule', async () => {
    const host = createFakeHost();
    host.install();
    const client = boot();
    await host.flush();
    client.start();
    client.over(RESULT);
    client.over(RESULT);
    expect(rules(host.log)).toEqual(['one-over-per-run']);
    expect(() => assertGameContract(host.log)).toThrow(GameContractError);
    expect(() => assertGameContract(host.log)).toThrow(/one-over-per-run/);
  });

  it('fails a game.over with no run started, and one after a reset', async () => {
    const host = createFakeHost();
    host.install();
    const client = boot();
    await host.flush();
    client.over(RESULT);
    client.start();
    host.reset();
    client.over(RESULT);
    expect(rules(host.log)).toEqual(['start-before-over', 'start-before-over']);
  });

  it('fails a run started before game.init', () => {
    const host = createFakeHost({ init: false });
    host.install();
    post({ method: 'game.ready', params: {} });
    post({ method: 'game.start', params: {} });
    expect(rules(host.log)).toEqual(['no-start-before-init']);
  });

  it('fails a page whose first message is not game.ready', () => {
    const host = createFakeHost({ init: false });
    host.install();
    post({ method: 'game.phase', params: { phase: 'ready' } });
    expect(rules(host.log)).toEqual(['first-message-ready']);
    expect(rules([])).toEqual(['first-message-ready']);
  });

  it('lets app.* messages come first, as every page says app.ready', () => {
    const host = createFakeHost({ init: false });
    host.install();
    post({ method: 'app.ready', params: {} });
    post({ method: 'app.interceptBack', params: { enabled: true } });
    post({ method: 'game.ready', params: {} });
    post({ method: 'app.close', params: {} });
    expect(rules(host.log)).toEqual([]);

    const noGame = createFakeHost({ init: false });
    win = new EventTarget() as Page;
    vi.stubGlobal('window', win);
    noGame.install();
    post({ method: 'app.ready', params: {} });
    expect(rules(noGame.log)).toEqual(['first-message-ready']);
    expect(checkGameContract(noGame.log)[0]!.detail).toMatch(/no game message/);
  });

  it('still fails a game message sent before game.ready, whatever app.* came first', () => {
    const host = createFakeHost({ init: false });
    host.install();
    post({ method: 'app.ready', params: {} });
    post({ method: 'game.start', params: {} });
    expect(rules(host.log)).toContain('first-message-ready');
  });

  it('fails a message that does not parse, or is not a game notification', () => {
    const host = createFakeHost({ init: false });
    host.install();
    post({ method: 'game.ready', params: {} });
    post({ score: 1 });
    post({ method: 'link.open', params: { url: 'https://example.com' } });
    post({ method: 'game.over', params: { score: -1 } });
    post({ id: 'r1', method: 'backend.call', params: { fn: 'submit' } });
    expect(rules(host.log)).toEqual(['every-message-parses', 'every-message-parses', 'every-message-parses', 'every-message-parses']);
  });
});

describe('a game page the host presents as a shell page', () => {
  it('hears nothing back, and sends nothing', () => {
    const host = createFakeHost({ presentation: 'shell', capabilities: ['haptic'] });
    host.install();
    const onNoHost = vi.fn();
    boot({ onNoHost });
    expect(onNoHost).toHaveBeenCalledTimes(1);
    expect(host.methods()).toEqual([]);
  });
});

describe('the fake host acting on a notification', () => {
  const inits = (host: ReturnType<typeof createFakeHost>) => host.log.filter((e) => e.from === 'host' && e.event === 'game.init');

  it('answers game.ready with game.init for a game page', async () => {
    const host = createFakeHost();
    host.install();
    post({ method: 'app.ready', params: {} });
    post({ method: 'game.ready', params: {} });
    await host.flush();
    expect(inits(host)).toHaveLength(1);
  });

  it('drops game.ready from a page that is not a game, as the app does: it is logged, and nothing follows', async () => {
    const host = createFakeHost({ presentation: 'shell', capabilities: ['haptic'] });
    host.install();
    post({ method: 'app.ready', params: {} });
    post({ method: 'game.ready', params: {} });
    await host.flush();
    expect(host.methods()).toEqual(['app.ready', 'game.ready']);
    expect(inits(host)).toEqual([]);
  });
});

describe('the fake host answering a request', () => {
  /** What the page posts and the host answers, read back from the host's log. */
  const answerTo = async (host: ReturnType<typeof createFakeHost>, message: Record<string, unknown>) => {
    host.install();
    post(message);
    await host.flush();
    const entry = [...host.log].reverse().find((e) => e.from === 'host' && e.event === 'response');
    return entry?.from === 'host' ? (entry.data as { ok: boolean; result?: unknown; error?: { code: string } }) : undefined;
  };
  const backendCall = { id: 'r1', method: 'backend.call', params: { fn: 'submit' } };

  it('answers not_declared for a capability the page does not declare', async () => {
    const response = await answerTo(createFakeHost({ capabilities: ['haptic'] }), backendCall);
    expect(response).toMatchObject({ id: 'r1', ok: false, error: { code: 'not_declared' } });
  });

  it('answers unsupported for a capability the page declares and the host lacks', async () => {
    const response = await answerTo(createFakeHost({ capabilities: ['backend'], unsupported: ['backend'] }), backendCall);
    expect(response).toMatchObject({ ok: false, error: { code: 'unsupported' } });
  });

  it('answers not_declared when the capability is both undeclared and unsupported', async () => {
    const response = await answerTo(createFakeHost({ capabilities: [], unsupported: ['backend'] }), backendCall);
    expect(response).toMatchObject({ ok: false, error: { code: 'not_declared' } });
  });

  it('answers a granted request with its result', async () => {
    const response = await answerTo(createFakeHost({ capabilities: ['backend'] }), backendCall);
    expect(response).toMatchObject({ id: 'r1', ok: true, result: null });
  });

  it('answers invalid_params for params the guard refuses, and unsupported for a method it does not know', async () => {
    const bad = await answerTo(createFakeHost({ capabilities: ['backend'] }), { id: 'r1', method: 'backend.call', params: { fn: 'Not Valid' } });
    expect(bad).toMatchObject({ ok: false, error: { code: 'invalid_params' } });
    const unknown = await answerTo(createFakeHost({ capabilities: ['backend'] }), { id: 'r2', method: 'demo.echo', params: {} });
    expect(unknown).toMatchObject({ id: 'r2', ok: false, error: { code: 'unsupported' } });
    const notify = await answerTo(createFakeHost({ capabilities: ['haptic'] }), { id: 'r3', method: 'haptic.impact', params: { style: 'light' } });
    expect(notify).toMatchObject({ id: 'r3', ok: false, error: { code: 'unsupported' } });
  });

  it('logs a cancel and answers nothing', async () => {
    const host = createFakeHost({ capabilities: ['backend'], failureModes: { 'backend.call': 'timeout' } });
    host.install();
    post(backendCall);
    post({ cancel: { id: 'r1' } });
    await host.flush();
    expect(host.methods()).toEqual(['backend.call', 'cancel']);
    expect(host.messages.at(-1)).toEqual({ cancel: { id: 'r1' } });
    expect(host.log.some((e) => e.from === 'host')).toBe(false);
  });
});

describe('BOUND_FIXTURES', () => {
  it('is the published JSON file', () => {
    const file = JSON.parse(readFileSync(new URL('../fixtures/bounds.json', import.meta.url), 'utf8'));
    expect(BOUND_FIXTURES).toEqual(file);
  });

  // Copied from skkuverse-app packages/wave-run/src/game/bound.test.ts and
  // packages/subway-typing/src/bound.test.ts, which the rules tests agree with.
  it('pins the bound points the games and the rules pin today', () => {
    expect(BOUND_FIXTURES['wave-run'].maxScoreAfterSeconds).toEqual([
      { seconds: 0, maxScore: 94 },
      { seconds: 60, maxScore: 850 },
      { seconds: 300, maxScore: 5432 },
      { seconds: 600, maxScore: 11282 },
    ]);
    expect(BOUND_FIXTURES['subway-typing']).toEqual({ totalKeys: 238, minRunMs: 9520 });
  });
});
