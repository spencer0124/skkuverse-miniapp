import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, Haptic } from '../src';
import { bootGame } from '../src/game';
import { type Viewport } from '../src/protocol';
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

type Page = EventTarget & Record<string, unknown>;
let win: Page;
let stops: (() => void)[];

beforeEach(() => {
  // No document: the fake host records the CSS variables itself.
  win = new EventTarget() as Page;
  stops = [];
  vi.stubGlobal('window', win);
});

afterEach(() => {
  for (const stop of stops) stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function boot(handlers: Partial<Parameters<typeof bootGame>[0]> = {}) {
  const stop = bootGame({ onPause: () => {}, ...handlers });
  stops.push(stop);
  return stop;
}

/** A page posting by hand, the way G2 forbids: for the messages the SDK never makes. */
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

  it('completes the handshake and a haptic tap that keep the contract', async () => {
    const host = createFakeHost({ capabilities: ['haptic'] });
    host.install();
    boot();
    await host.flush();
    await App.ready();
    Haptic.impact('light');
    expect(host.methods()).toEqual(['app.ready', 'haptic.impact']);
    expect(checkGameContract(host.log)).toEqual([]);
    expect(() => assertGameContract(host.log)).not.toThrow();
  });

  it('completes the handshake when it arrives after the page booted', async () => {
    vi.useFakeTimers();
    const host = createFakeHost();
    boot();
    vi.advanceTimersByTime(500);
    host.install();
    await vi.advanceTimersByTimeAsync(50);
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('drives the page with the events the app sends it', async () => {
    const host = createFakeHost();
    host.install();
    const calls: string[] = [];
    boot({ onPause: () => calls.push('pause'), onResume: () => calls.push('resume'), onBack: () => calls.push('back') });
    await host.flush();
    await App.ready();
    host.visibility(false);
    host.visibility(true);
    host.back();
    expect(calls).toEqual(['pause', 'resume', 'back']);
  });

  it('refuses to send before it is installed', () => {
    expect(() => createFakeHost().visibility(false)).toThrow(/before the fake host was installed/);
  });
});

describe('the contract', () => {
  const rules = (log: readonly ContractEntry[]) => checkGameContract(log).map((v) => v.rule);

  it('allows every message a registered method takes, a request and a cancel too', () => {
    const host = createFakeHost({ capabilities: ['haptic', 'backend'] });
    host.install();
    post({ method: 'app.ready', params: {} });
    post({ method: 'app.interceptBack', params: { enabled: true } });
    post({ method: 'haptic.impact', params: { style: 'light' } });
    post({ id: 'r1', method: 'backend.call', params: { fn: 'submit', data: { score: 120 } } });
    post({ cancel: { id: 'r1' } });
    post({ method: 'app.close', params: {} });
    expect(rules(host.log)).toEqual([]);
    expect(rules([])).toEqual([]);
  });

  it('fails a message that does not parse, and names the rule', () => {
    const host = createFakeHost();
    host.install();
    post({ method: 'app.ready', params: {} });
    post({ score: 1 });
    post({ method: 'haptic.impact', params: { style: 'huge' } });
    post({ method: 'backend.call', params: { fn: 'submit' } });
    expect(rules(host.log)).toEqual(['every-message-parses', 'every-message-parses', 'every-message-parses']);
    expect(() => assertGameContract(host.log)).toThrow(GameContractError);
    expect(() => assertGameContract(host.log)).toThrow(/every-message-parses \(entry 1\)/);
  });

  it('fails a request whose params its guard refuses, and one for a method nothing lists', () => {
    const host = createFakeHost({ capabilities: ['backend'] });
    host.install();
    post({ id: 'r1', method: 'backend.call', params: { fn: 'Not Valid' } });
    post({ id: 'r2', method: 'demo.echo', params: {} });
    expect(rules(host.log)).toEqual(['every-message-parses', 'every-message-parses']);
  });
});

describe('a page that still sends game.*', () => {
  const GAME_NOTIFICATIONS = [
    { method: 'game.ready', params: {} },
    { method: 'game.start', params: {} },
    { method: 'game.phase', params: { phase: 'running' } },
    { method: 'game.layout', params: { rect: { x: 0, y: 0, width: 390, height: 600 } } },
    { method: 'game.over', params: { score: 120, ticks: 600, hit: null, revives: 0, revivesLeft: 0 } },
  ];

  it('gets nothing: the host logs each as a message it cannot parse, acts on none and sends no event', async () => {
    for (const presentation of ['game', 'shell'] as const) {
      const host = createFakeHost({ presentation, capabilities: ['haptic'] });
      host.install();
      post({ method: 'app.ready', params: {} });
      for (const message of GAME_NOTIFICATIONS) post(message);
      await host.flush();
      expect(host.messages.slice(1)).toEqual(GAME_NOTIFICATIONS.map(() => null));
      expect(host.log.filter((entry) => entry.from === 'host')).toEqual([]);
      expect(checkGameContract(host.log).map((v) => v.rule)).toEqual(GAME_NOTIFICATIONS.map(() => 'every-message-parses'));
      win = new EventTarget() as Page;
      vi.stubGlobal('window', win);
    }
  });

  it('is answered unsupported to a request for a game method, as for any method nothing lists', async () => {
    const host = createFakeHost({ presentation: 'game', capabilities: ['haptic'] });
    host.install();
    post({ id: 'r1', method: 'game.over', params: GAME_NOTIFICATIONS[4]!.params });
    await host.flush();
    const entry = host.log.find((e) => e.from === 'host' && e.event === 'response');
    expect(entry?.from === 'host' && entry.data).toMatchObject({ id: 'r1', ok: false, error: { code: 'unsupported' } });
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

  /** What the host sent the page, by event name, in order. */
  const hostSaid = (host: ReturnType<typeof createFakeHost>) => host.log.flatMap((entry) => (entry.from === 'host' ? [entry.event] : []));

  it('acks a granted request with its id before it answers', async () => {
    const host = createFakeHost({ capabilities: ['backend'] });
    await answerTo(host, backendCall);

    expect(hostSaid(host)).toEqual(['ack', 'response']);
    expect(host.log.find((entry) => entry.from === 'host' && entry.event === 'ack')).toMatchObject({ data: { ack: { id: 'r1' } } });
  });

  it.each([
    ['a capability the page does not declare', { capabilities: ['haptic'] }, backendCall],
    ['a capability the host lacks', { capabilities: ['backend'], unsupported: ['backend'] }, backendCall],
    ['params the guard refuses', { capabilities: ['backend'] }, { id: 'r1', method: 'backend.call', params: { fn: 'Not Valid' } }],
    ['a method nothing lists', { capabilities: ['backend'] }, { id: 'r1', method: 'demo.echo', params: {} }],
    ['a notify method', { capabilities: ['haptic'] }, { id: 'r1', method: 'haptic.impact', params: { style: 'light' } }],
  ] as const)('refuses %s with its response and no ack', async (_label, options, message) => {
    const host = createFakeHost(options);
    await answerTo(host, message);

    expect(hostSaid(host)).toEqual(['response']);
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
    expect(hostSaid(host)).toEqual(['ack']);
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
