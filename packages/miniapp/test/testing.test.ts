import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, Haptic } from '../src';
import { bootGame } from '../src/game';
import { type Viewport } from '../src/protocol';
import {
  assertGameContract,
  BOUND_FIXTURES,
  CallableError,
  checkGameContract,
  createFakeHost,
  GameContractError,
  type ContractEntry,
} from '../src/testing';

/** A game page that declares `ads.rewarded`. */
const ADS_PAGE = { capabilities: ['ads.rewarded'] } as const;

/** A page that declares `backend` and lists the callable `submit`. */
const FIREBASE_PAGE = { capabilities: ['backend'], backend: { kind: 'firebase', functions: ['submit'] } } as const;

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
  it('defines the host object, the grants and the CSS variables the bootstrap script defines', () => {
    const host = createFakeHost({ viewport: VIEWPORT, manifest: { capabilities: ['haptic', 'share'] }, unsupported: ['share'] });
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
    const host = createFakeHost({ manifest: { capabilities: ['haptic'] } });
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
    const host = createFakeHost({ manifest: { capabilities: ['haptic', 'backend'], backend: { kind: 'firebase', functions: ['submit'] } } });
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
    const host = createFakeHost({ manifest: FIREBASE_PAGE });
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
      const host = createFakeHost({ manifest: { presentation, capabilities: ['haptic'] } });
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
    const host = createFakeHost({ manifest: { presentation: 'game', capabilities: ['haptic'] } });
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
    const response = await answerTo(createFakeHost({ manifest: { capabilities: ['haptic'] } }), backendCall);
    expect(response).toMatchObject({ id: 'r1', ok: false, error: { code: 'not_declared' } });
  });

  it('answers unsupported for a capability the page declares and the host lacks', async () => {
    const response = await answerTo(createFakeHost({ manifest: FIREBASE_PAGE, unsupported: ['backend'] }), backendCall);
    expect(response).toMatchObject({ ok: false, error: { code: 'unsupported' } });
  });

  it('answers not_declared when the capability is both undeclared and unsupported', async () => {
    const response = await answerTo(createFakeHost({ manifest: { capabilities: [] }, unsupported: ['backend'] }), backendCall);
    expect(response).toMatchObject({ ok: false, error: { code: 'not_declared' } });
  });

  it('answers a granted request with its result', async () => {
    const response = await answerTo(createFakeHost({ manifest: FIREBASE_PAGE }), backendCall);
    expect(response).toMatchObject({ id: 'r1', ok: true, result: null });
  });

  /** What the host sent the page, by event name, in order. */
  const hostSaid = (host: ReturnType<typeof createFakeHost>) => host.log.flatMap((entry) => (entry.from === 'host' ? [entry.event] : []));

  it('acks a granted request with its id before it answers', async () => {
    const host = createFakeHost({ manifest: FIREBASE_PAGE });
    await answerTo(host, backendCall);

    expect(hostSaid(host)).toEqual(['ack', 'response']);
    expect(host.log.find((entry) => entry.from === 'host' && entry.event === 'ack')).toMatchObject({ data: { ack: { id: 'r1' } } });
  });

  it.each([
    ['a capability the page does not declare', { manifest: { capabilities: ['haptic'] } }, backendCall],
    ['a capability the host lacks', { manifest: FIREBASE_PAGE, unsupported: ['backend'] }, backendCall],
    ['params the guard refuses', { manifest: FIREBASE_PAGE }, { id: 'r1', method: 'backend.call', params: { fn: 'Not Valid' } }],
    ['a method nothing lists', { manifest: FIREBASE_PAGE }, { id: 'r1', method: 'demo.echo', params: {} }],
    ['a notify method', { manifest: { capabilities: ['haptic'] } }, { id: 'r1', method: 'haptic.impact', params: { style: 'light' } }],
  ] as const)('refuses %s with its response and no ack', async (_label, options, message) => {
    const host = createFakeHost(options);
    await answerTo(host, message);

    expect(hostSaid(host)).toEqual(['response']);
  });

  it('answers invalid_params for params the guard refuses, and unsupported for a method it does not know', async () => {
    const bad = await answerTo(createFakeHost({ manifest: FIREBASE_PAGE }), { id: 'r1', method: 'backend.call', params: { fn: 'Not Valid' } });
    expect(bad).toMatchObject({ ok: false, error: { code: 'invalid_params' } });
    const unknown = await answerTo(createFakeHost({ manifest: FIREBASE_PAGE }), { id: 'r2', method: 'demo.echo', params: {} });
    expect(unknown).toMatchObject({ id: 'r2', ok: false, error: { code: 'unsupported' } });
    const notify = await answerTo(createFakeHost({ manifest: { capabilities: ['haptic'] } }), { id: 'r3', method: 'haptic.impact', params: { style: 'light' } });
    expect(notify).toMatchObject({ id: 'r3', ok: false, error: { code: 'unsupported' } });
  });

  it('logs a cancel and answers nothing', async () => {
    const host = createFakeHost({ manifest: FIREBASE_PAGE, failures: { 'backend.call': 'timeout' } });
    host.install();
    post(backendCall);
    post({ cancel: { id: 'r1' } });
    await host.flush();
    expect(host.methods()).toEqual(['backend.call', 'cancel']);
    expect(host.messages.at(-1)).toEqual({ cancel: { id: 'r1' } });
    expect(hostSaid(host)).toEqual(['ack']);
  });
});

describe('the fake host\'s handlers', () => {
  const settle = async (host: ReturnType<typeof createFakeHost>) => {
    host.install();
    post({ method: 'app.ready', params: {} });
    await host.flush();
  };
  /** The responses the host sent, in order. */
  const answers = (host: ReturnType<typeof createFakeHost>) =>
    host.log.flatMap((entry) => (entry.from === 'host' && entry.event === 'response' ? [entry.data] : []));

  it('never grants a capability: a handler for a page that declares nothing is not called, and the request is not_declared', async () => {
    const backend = vi.fn(() => 1);
    const showRewarded = vi.fn(() => ({ granted: true, rewardId: 'test-1' }) as const);
    const host = createFakeHost({ manifest: { capabilities: [] }, handlers: { 'backend.call': backend, 'ads.showRewarded': showRewarded } });
    await settle(host);
    expect((win.skkuverse as { capabilities: Record<string, string> }).capabilities).toMatchObject({ backend: 'not_declared', 'ads.rewarded': 'not_declared' });

    post({ id: 'r1', method: 'backend.call', params: { fn: 'submit' } });
    post({ id: 'r2', method: 'ads.showRewarded', params: { placement: 'revive' } });
    await host.flush();

    expect(backend).not.toHaveBeenCalled();
    expect(showRewarded).not.toHaveBeenCalled();
    expect(answers(host)).toEqual([
      { id: 'r1', ok: false, error: expect.objectContaining({ code: 'not_declared' }) },
      { id: 'r2', ok: false, error: expect.objectContaining({ code: 'not_declared' }) },
    ]);
  });

  it('answers a backend.call with the handler\'s result, and a name the manifest does not list with not_declared and no ack', async () => {
    const host = createFakeHost({ manifest: FIREBASE_PAGE, handlers: { 'backend.call': ({ data }) => ({ got: data }) } });
    await settle(host);

    post({ id: 'r1', method: 'backend.call', params: { fn: 'submit', data: { n: 1 } } });
    post({ id: 'r2', method: 'backend.call', params: { fn: 'refund' } });
    await host.flush();

    expect(answers(host)).toEqual([
      { id: 'r2', ok: false, error: { code: 'not_declared', message: expect.stringContaining('refund') } },
      { id: 'r1', ok: true, result: { got: { n: 1 } } },
    ]);
  });

  it('answers a handler that throws CallableError with the backend code, and any other throw with internal', async () => {
    const host = createFakeHost({
      manifest: { capabilities: ['backend'], backend: { kind: 'firebase', functions: ['denied', 'broken'] } },
      handlers: {
        'backend.call': ({ fn }) => {
          if (fn === 'denied') throw new CallableError('permission-denied');
          throw new RangeError('boom');
        },
      },
    });
    await settle(host);

    post({ id: 'r1', method: 'backend.call', params: { fn: 'denied' } });
    post({ id: 'r2', method: 'backend.call', params: { fn: 'broken' } });
    await host.flush();

    expect(answers(host)).toEqual([
      { id: 'r1', ok: false, error: { code: 'backend', message: 'permission-denied', data: { code: 'permission-denied' } } },
      { id: 'r2', ok: false, error: { code: 'internal', message: 'boom' } },
    ]);
  });

  it('answers ads.showRewarded with the script\'s outcome, which sees the placement', async () => {
    const host = createFakeHost({ manifest: ADS_PAGE, handlers: { 'ads.showRewarded': ({ placement }) => ({ granted: true, rewardId: `test-${placement}` }) } });
    await settle(host);
    post({ id: 'r1', method: 'ads.showRewarded', params: { placement: 'revive' } });
    await host.flush();
    expect(answers(host)).toEqual([{ id: 'r1', ok: true, result: { granted: true, rewardId: 'test-revive' } }]);
  });

  it('delivers adsAvailable as availability events once the page is ready, and not before', async () => {
    const host = createFakeHost({ manifest: ADS_PAGE, adsAvailable: { revive: true, 'double-coins': false } });
    host.install();
    expect(host.log).toEqual([]);

    post({ method: 'app.ready', params: {} });

    expect(host.log.filter((entry) => entry.from === 'host')).toEqual([
      { from: 'host', event: 'ads.availability', data: { placement: 'revive', available: true }, raw: '{"event":"ads.availability","data":{"placement":"revive","available":true}}' },
      { from: 'host', event: 'ads.availability', data: { placement: 'double-coins', available: false }, raw: '{"event":"ads.availability","data":{"placement":"double-coins","available":false}}' },
    ]);
  });

  it('refuses an adsAvailable key that is no placement, at creation', () => {
    expect(() => createFakeHost({ adsAvailable: { Revive: true } })).toThrow(/Revive/);
    expect(() => createFakeHost({ adsAvailable: { 'ad unit 3': true } })).toThrow(/no placement/);
  });

  it.each([-1, Number.NaN, 2 ** 31, 1.5e10])('refuses a lateMs of %s, as it does a slowMs', (lateMs) => {
    expect(() => createFakeHost({ failures: { 'backend.call': { lateMs } } })).toThrow(/lateMs/);
  });

  it('takes a late request when the page has not cancelled, and drops it when it has', async () => {
    vi.useFakeTimers();
    const submit = vi.fn(() => 'ok');
    const host = createFakeHost({ manifest: FIREBASE_PAGE, handlers: { 'backend.call': submit }, failures: { 'backend.call': { lateMs: 3_000 } } });
    await settle(host);

    post({ id: 'r1', method: 'backend.call', params: { fn: 'submit' } });
    post({ id: 'r2', method: 'backend.call', params: { fn: 'submit' } });
    post({ cancel: { id: 'r2' } });
    await vi.advanceTimersByTimeAsync(2_999);
    expect(submit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(submit).toHaveBeenCalledTimes(1);
    expect(host.log.flatMap((entry) => (entry.from === 'host' && entry.event === 'ack' ? [(entry.data as { ack: { id: string } }).ack.id] : []))).toEqual(['r1']);
    expect(answers(host)).toEqual([{ id: 'r1', ok: true, result: 'ok' }]);
  });

  it('remembers a cancel for an id it has not seen, and drops the request that comes for it', async () => {
    vi.useFakeTimers();
    const submit = vi.fn(() => 'ok');
    const host = createFakeHost({ manifest: FIREBASE_PAGE, handlers: { 'backend.call': submit }, failures: { 'backend.call': { lateMs: 100 } } });
    await settle(host);

    post({ cancel: { id: 'r9' } });
    post({ id: 'r9', method: 'backend.call', params: { fn: 'submit' } });
    await vi.advanceTimersByTimeAsync(1_000);

    expect(submit).not.toHaveBeenCalled();
    expect(answers(host)).toEqual([]);
  });

  describe('an ad that is already showing', () => {
    const show = (id: string, placement = 'revive') => post({ id, method: 'ads.showRewarded', params: { placement } });
    const GRANTED = { granted: true, rewardId: 'test-1' } as const;

    it('refuses a concurrent show with busy and no ack, and grants one ad', async () => {
      let finish!: (outcome: typeof GRANTED) => void;
      const showRewarded = vi.fn(() => new Promise<typeof GRANTED>((resolve) => (finish = resolve)));
      const host = createFakeHost({ manifest: ADS_PAGE, handlers: { 'ads.showRewarded': showRewarded } });
      await settle(host);

      show('r1');
      show('r2');
      show('r3', 'double-coins');
      await host.flush();
      finish(GRANTED);
      await host.flush();

      expect(showRewarded).toHaveBeenCalledTimes(1);
      expect(host.grants).toEqual([{ placement: 'revive', rewardId: 'test-1' }]);
      expect(host.log.flatMap((entry) => (entry.from === 'host' && entry.event === 'ack' ? [(entry.data as { ack: { id: string } }).ack.id] : []))).toEqual(['r1']);
      expect(answers(host)).toEqual([
        { id: 'r2', ok: false, error: expect.objectContaining({ code: 'busy' }) },
        { id: 'r3', ok: false, error: expect.objectContaining({ code: 'busy' }) },
        { id: 'r1', ok: true, result: GRANTED },
      ]);
    });

    it('shows the next ad once the last one ended', async () => {
      const showRewarded = vi.fn(() => GRANTED);
      const host = createFakeHost({ manifest: ADS_PAGE, handlers: { 'ads.showRewarded': showRewarded } });
      await settle(host);

      show('r1');
      await host.flush();
      show('r2');
      await host.flush();

      expect(showRewarded).toHaveBeenCalledTimes(2);
      expect(answers(host).map((answer) => (answer as { ok: boolean }).ok)).toEqual([true, true]);
    });

    it('is not held by a script that throws', async () => {
      const showRewarded = vi.fn().mockRejectedValueOnce(new Error('no ad')).mockReturnValueOnce(GRANTED);
      const host = createFakeHost({ manifest: ADS_PAGE, handlers: { 'ads.showRewarded': showRewarded } });
      await settle(host);

      show('r1');
      await host.flush();
      show('r2');
      await host.flush();

      expect(answers(host)).toEqual([
        { id: 'r1', ok: false, error: expect.objectContaining({ code: 'internal' }) },
        { id: 'r2', ok: true, result: GRANTED },
      ]);
    });

    it('frees the slot at once when a request is cancelled before its ad started: a show right after is not busy', async () => {
      vi.useFakeTimers();
      const showRewarded = vi.fn(() => GRANTED);
      const host = createFakeHost({ manifest: ADS_PAGE, handlers: { 'ads.showRewarded': showRewarded }, failures: { 'ads.showRewarded': { slowMs: 1_000 } } });
      await settle(host);

      show('r1');
      await vi.advanceTimersByTimeAsync(200);
      post({ cancel: { id: 'r1' } });
      show('r2');
      await vi.advanceTimersByTimeAsync(2_000);

      expect(showRewarded).toHaveBeenCalledTimes(1);
      expect(answers(host)).toEqual([{ id: 'r2', ok: true, result: GRANTED }]);
    });

    it('does not let a cancelled request\'s delayed start free the slot of the request that took it', async () => {
      vi.useFakeTimers();
      let finish!: (outcome: typeof GRANTED) => void;
      const showRewarded = vi.fn(() => new Promise<typeof GRANTED>((resolve) => (finish = resolve)));
      const host = createFakeHost({ manifest: ADS_PAGE, handlers: { 'ads.showRewarded': showRewarded }, failures: { 'ads.showRewarded': { slowMs: 1_000 } } });
      await settle(host);

      show('r1');
      await vi.advanceTimersByTimeAsync(100);
      post({ cancel: { id: 'r1' } });
      show('r2');
      await vi.advanceTimersByTimeAsync(950);
      show('r3');
      await vi.advanceTimersByTimeAsync(150);

      expect(answers(host)).toEqual([{ id: 'r3', ok: false, error: expect.objectContaining({ code: 'busy' }) }]);
      finish(GRANTED);
      await vi.advanceTimersByTimeAsync(10);
      expect(showRewarded).toHaveBeenCalledTimes(1);
      expect(answers(host).at(-1)).toEqual({ id: 'r2', ok: true, result: GRANTED });
    });

    it('keeps the slot of an ad that started, whatever a cancel says: a show during it is busy', async () => {
      let finish!: (outcome: typeof GRANTED) => void;
      const showRewarded = vi.fn(() => new Promise<typeof GRANTED>((resolve) => (finish = resolve)));
      const host = createFakeHost({ manifest: ADS_PAGE, handlers: { 'ads.showRewarded': showRewarded } });
      await settle(host);

      show('r1');
      await host.flush();
      post({ cancel: { id: 'r1' } });
      show('r2');
      await host.flush();
      finish(GRANTED);
      await host.flush();

      expect(showRewarded).toHaveBeenCalledTimes(1);
      expect(answers(host)).toEqual([{ id: 'r2', ok: false, error: expect.objectContaining({ code: 'busy' }) }]);
      expect(host.grants).toEqual([{ placement: 'revive', rewardId: 'test-1' }]);
    });

    it('is not held by a request cancelled before its ad started', async () => {
      vi.useFakeTimers();
      const showRewarded = vi.fn(() => GRANTED);
      const host = createFakeHost({ manifest: ADS_PAGE, handlers: { 'ads.showRewarded': showRewarded }, failures: { 'ads.showRewarded': { slowMs: 1_000 } } });
      await settle(host);

      show('r1');
      post({ cancel: { id: 'r1' } });
      await vi.advanceTimersByTimeAsync(2_000);
      show('r2');
      await vi.advanceTimersByTimeAsync(2_000);

      expect(showRewarded).toHaveBeenCalledTimes(1);
      expect(answers(host)).toEqual([{ id: 'r2', ok: true, result: GRANTED }]);
    });
  });

  it('records a cancel for an id it never saw and does nothing else with it: the next request still works', async () => {
    const showRewarded = vi.fn(() => ({ granted: true, rewardId: 'test-1' }) as const);
    const host = createFakeHost({ manifest: ADS_PAGE, handlers: { 'ads.showRewarded': showRewarded } });
    await settle(host);

    post({ cancel: { id: 'never-seen' } });
    post({ id: 'r1', method: 'ads.showRewarded', params: { placement: 'revive' } });
    await host.flush();

    expect(host.methods()).toEqual(['app.ready', 'cancel', 'ads.showRewarded']);
    expect(answers(host)).toEqual([{ id: 'r1', ok: true, result: { granted: true, rewardId: 'test-1' } }]);
  });

  it.each([
    ['at creation', () => createFakeHost({ failures: { 'ads.showRewarded': 'rate_limited' } })],
    ['in fail()', () => createFakeHost({ manifest: ADS_PAGE }).fail({ 'ads.showRewarded': 'rate_limited' })],
  ])('refuses the rate_limited error code for ads.showRewarded %s: pacing is the decline reason', (_where, make) => {
    expect(make).toThrow(/decline/);
  });

  it('still lets another request method fail with the rate_limited error code', () => {
    expect(() => createFakeHost({ failures: { 'backend.call': 'rate_limited' } })).not.toThrow();
  });

  it('opens a ranking on leaderboard.open only for a page that is granted it', async () => {
    const granted = createFakeHost({ manifest: { capabilities: ['leaderboard'] } });
    await settle(granted);
    post({ method: 'leaderboard.open', params: {} });
    expect(granted.leaderboardOpen).toBe(true);
    granted.dispose();

    const refused = createFakeHost({ manifest: { capabilities: ['haptic'] } });
    await settle(refused);
    post({ method: 'leaderboard.open', params: {} });
    expect(refused.leaderboardOpen).toBe(false);
    expect(refused.log.some((entry) => entry.from === 'host' && entry.event === 'app.visibility')).toBe(false);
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
