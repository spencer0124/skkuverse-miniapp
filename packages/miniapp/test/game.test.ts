import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootGame, HOST_SLOW_POLL_MS, HOST_WAIT_MS, type GameClient, type GameHandlers } from '../src/game';
import {
  hostBootstrapScript,
  parseMessage,
  resolveCapabilities,
  type Capability,
  type Presentation,
  type Viewport,
} from '../src/protocol';

const VIEWPORT: Viewport = {
  safeArea: { top: 47, bottom: 34, left: 0, right: 0 },
  contentSafeArea: { top: 0, bottom: 0, left: 0, right: 0 },
  chrome: 'opaque',
};

type Page = EventTarget & Record<string, unknown>;
let win: Page;
let sent: string[];
let css: Map<string, string>;
let clients: GameClient[];

/** A fresh page with no host yet: a window, and a document for the bootstrap's CSS variables. */
beforeEach(() => {
  vi.useFakeTimers();
  win = new EventTarget() as Page;
  sent = [];
  css = new Map();
  clients = [];
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', {
    documentElement: { style: { setProperty: (k: string, v: string) => css.set(k, v) }, setAttribute: () => {} },
  });
});

afterEach(() => {
  for (const client of clients) client.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The host arrives: its message channel, then its real bootstrap script. */
function hostArrives(presentation: Presentation = 'game', declared: readonly Capability[] = ['haptic']) {
  win.ReactNativeWebView = { postMessage: (s: string) => sent.push(s) };
  const capabilities = resolveCapabilities(declared, declared);
  new Function(hostBootstrapScript({ presentation, capabilities, viewport: VIEWPORT }))();
}

function send(event: string, data: unknown = {}) {
  (win.skkuverse as { receive(json: string): void }).receive(JSON.stringify({ event, data }));
}

/** Let the handshake's microtask run: `bootGame` sends `game.ready` after `App.ready()` resolves. */
const settle = () => vi.advanceTimersByTimeAsync(0);

const methods = () =>
  sent.map((s) => {
    const message = parseMessage(s);
    return message !== null && 'method' in message ? message.method : `unparsed:${s}`;
  });

function boot(handlers: Partial<GameHandlers> = {}) {
  const all = { onInit: vi.fn(), ...handlers };
  const client = bootGame(all);
  clients.push(client);
  return { client, handlers: all };
}

/** A trusted event, as the browser would deliver one. A test cannot make one otherwise. */
function trusted(type: string) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'isTrusted', { value: true });
  return event;
}

describe('the handshake', () => {
  it('says app.ready, then game.ready, when the host is already there', async () => {
    hostArrives();
    const onViewport = vi.fn();
    boot({ onViewport, rect: () => ({ x: 0, y: 100, width: 390, height: 60 }) });
    await settle();
    expect(sent.map((s) => parseMessage(s))).toEqual([
      { method: 'app.ready', params: {} },
      { method: 'game.ready', params: { rect: { x: 0, y: 100, width: 390, height: 60 } } },
    ]);
    expect(onViewport).toHaveBeenCalledWith(VIEWPORT);
    // The bootstrap fitted the insets; the page reads them as CSS variables.
    expect(css.get('--sv-inset-top')).toBe('47px');
  });

  it('waits for a host global that arrives late, as on a replaced Android document', async () => {
    const { handlers } = boot();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(sent).toEqual([]);
    hostArrives();
    await vi.advanceTimersByTimeAsync(60);
    expect(methods()).toEqual(['app.ready', 'game.ready']);
    await vi.advanceTimersByTimeAsync(HOST_WAIT_MS);
    expect(methods()).toEqual(['app.ready', 'game.ready']);
    expect(handlers.onInit).not.toHaveBeenCalled();
  });

  it('says so once after the bounded wait, then still connects to a host that arrives at 15 s', async () => {
    const onNoHost = vi.fn();
    const onViewport = vi.fn();
    const { client, handlers } = boot({ onNoHost, onViewport });
    await vi.advanceTimersByTimeAsync(HOST_WAIT_MS - 100);
    expect(onNoHost).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(onNoHost).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(15_000 - HOST_WAIT_MS - 100);
    expect(sent).toEqual([]);

    hostArrives();
    await vi.advanceTimersByTimeAsync(HOST_SLOW_POLL_MS);
    expect(methods()).toEqual(['app.ready', 'game.ready']);
    expect(onViewport).toHaveBeenCalledWith(VIEWPORT);
    send('game.init', { hi: 7, sound: true });
    expect(handlers.onInit).toHaveBeenCalledWith({ hi: 7, sound: true });
    expect(client.start()).toBe(true);

    // Found: no more looking, and onNoHost never again.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(methods()).toEqual(['app.ready', 'game.ready', 'game.start']);
    expect(onNoHost).toHaveBeenCalledTimes(1);
  });

  it('keeps looking slowly, not every poll, after the bounded wait', () => {
    const onNoHost = vi.fn();
    boot({ onNoHost });
    vi.advanceTimersByTime(HOST_WAIT_MS + 100);
    const lookups = vi.fn();
    Object.defineProperty(win, 'skkuverse', { get: lookups, configurable: true });
    vi.advanceTimersByTime(HOST_SLOW_POLL_MS * 5);
    expect(lookups).toHaveBeenCalledTimes(5);
    expect(onNoHost).toHaveBeenCalledTimes(1);
  });

  it('checks again on load and pageshow, between slow polls', async () => {
    boot();
    await vi.advanceTimersByTimeAsync(HOST_WAIT_MS + 100);
    hostArrives();
    win.dispatchEvent(new Event('load'));
    await settle();
    expect(methods()).toEqual(['app.ready', 'game.ready']);
    win.dispatchEvent(new Event('pageshow'));
    await vi.advanceTimersByTimeAsync(HOST_SLOW_POLL_MS * 3);
    expect(methods()).toEqual(['app.ready', 'game.ready']);
  });

  it('treats a host that presents the page as a shell page as none', () => {
    hostArrives('shell', ['haptic']);
    const onNoHost = vi.fn();
    boot({ onNoHost });
    expect(onNoHost).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(HOST_WAIT_MS * 2);
    win.dispatchEvent(new Event('load'));
    expect(onNoHost).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
  });
});

describe('before game.init', () => {
  it('refuses to start a run and ignores host events', async () => {
    hostArrives();
    const onPause = vi.fn();
    const onRestart = vi.fn();
    const { client, handlers } = boot({ onPause, onRestart });
    await settle();
    expect(client.init).toBeNull();
    expect(client.start()).toBe(false);
    send('game.pause');
    send('game.restart');
    expect(onPause).not.toHaveBeenCalled();
    expect(onRestart).not.toHaveBeenCalled();
    expect(methods()).toEqual(['app.ready', 'game.ready']);

    send('game.init', { hi: 42, sound: false });
    expect(handlers.onInit).toHaveBeenCalledWith({ hi: 42, sound: false });
    expect(client.init).toEqual({ hi: 42, sound: false });
    expect(client.start()).toBe(true);
    expect(methods()).toEqual(['app.ready', 'game.ready', 'game.start']);
  });

  it('ignores a malformed game.init', () => {
    hostArrives();
    const { client, handlers } = boot();
    send('game.init', { hi: -1, sound: true });
    expect(handlers.onInit).not.toHaveBeenCalled();
    expect(client.start()).toBe(false);
  });
});

describe('host events', () => {
  function initialized(handlers: Partial<GameHandlers>) {
    hostArrives();
    const booted = boot(handlers);
    send('game.init', { hi: 0, sound: true });
    return booted;
  }

  it('obeys pause, resume, sound, reset and restart', () => {
    const calls: string[] = [];
    initialized({
      onPause: () => calls.push('pause'),
      onResume: () => calls.push('resume'),
      onSound: (on) => calls.push(`sound:${on}`),
      onReset: () => calls.push('reset'),
      onRestart: () => calls.push('restart'),
    });
    send('game.pause');
    send('game.resume');
    send('game.sound', { on: false });
    send('game.sound', { on: 'no' });
    send('game.reset');
    send('game.restart');
    send('game.revive');
    send('game.explode');
    expect(calls).toEqual(['pause', 'resume', 'sound:false', 'reset', 'restart']);
  });

  it('passes viewport changes on', () => {
    const onViewport = vi.fn();
    initialized({ onViewport });
    const next = { ...VIEWPORT, safeArea: { ...VIEWPORT.safeArea, top: 0 } };
    send('viewport.changed', next);
    expect(onViewport).toHaveBeenLastCalledWith(next);
    expect(css.get('--sv-inset-top')).toBe('0px');
  });

  it('installs no visibility handler: pausing is the host’s call', () => {
    const add = vi.spyOn(win, 'addEventListener');
    initialized({ onPause: vi.fn() });
    const types = add.mock.calls.map(([type]) => type);
    expect(types).not.toContain('visibilitychange');
    expect(types).not.toContain('blur');
    expect(types).not.toContain('pagehide');
  });
});

describe('reporting', () => {
  it('sends messages the host parses', async () => {
    hostArrives();
    const { client } = boot();
    await settle();
    send('game.init', { hi: 0, sound: true });
    client.start();
    client.phase('running');
    client.haptic('success');
    client.layout({ x: 10, y: 20, width: 300, height: 400 });
    client.over({ score: 850, ticks: 3600, hit: 'bus', revives: 1, revivesLeft: 1, validator: 'wave-run@1', telemetry: { pauses: 0 } });
    expect(sent.map((s) => parseMessage(s))).toEqual([
      { method: 'app.ready', params: {} },
      { method: 'game.ready', params: {} },
      { method: 'game.start', params: {} },
      { method: 'game.phase', params: { phase: 'running' } },
      { method: 'haptic.impact', params: { style: 'success' } },
      { method: 'game.layout', params: { rect: { x: 10, y: 20, width: 300, height: 400 } } },
      {
        method: 'game.over',
        params: { score: 850, ticks: 3600, hit: 'bus', revives: 1, revivesLeft: 1, validator: 'wave-run@1', telemetry: { pauses: 0 } },
      },
    ]);
  });

  it('is a no-op with no host', () => {
    const { client } = boot();
    client.phase('ready');
    client.over({ score: 1, ticks: 1, hit: null, revives: 0, revivesLeft: 0 });
    expect(sent).toEqual([]);
  });

  it('is a no-op while the host is injected but the handshake is not done: the window before the next search tick', async () => {
    const { client } = boot();
    await vi.advanceTimersByTimeAsync(1_020);
    hostArrives();
    const rect = { x: 10, y: 20, width: 300, height: 400 };

    expect(() => {
      client.layout(rect);
      client.haptic('light');
      client.phase('ready');
      client.over({ score: 1, ticks: 1, hit: null, revives: 0, revivesLeft: 0 });
    }).not.toThrow();
    expect(sent).toEqual([]);

    await vi.advanceTimersByTimeAsync(60);
    expect(methods()).toEqual(['app.ready', 'game.ready']);
    client.layout(rect);
    client.haptic('light');
    expect(methods()).toEqual(['app.ready', 'game.ready', 'game.layout', 'haptic.impact']);
  });
});

describe('the page guard and audio', () => {
  it('installs the guard before the game listens', () => {
    hostArrives();
    boot();
    let taps = 0;
    win.addEventListener('pointerdown', () => taps++);
    win.dispatchEvent(new Event('pointerdown', { cancelable: true }));
    expect(taps).toBe(0);
    win.dispatchEvent(trusted('pointerdown'));
    expect(taps).toBe(1);
  });

  it('opens audio on every press the player made, and never on a synthetic one', () => {
    hostArrives();
    const onAudioUnlock = vi.fn();
    boot({ onAudioUnlock });
    win.dispatchEvent(new Event('pointerdown'));
    win.dispatchEvent(new Event('keydown'));
    expect(onAudioUnlock).not.toHaveBeenCalled();
    win.dispatchEvent(trusted('pointerdown'));
    win.dispatchEvent(trusted('keydown'));
    expect(onAudioUnlock).toHaveBeenCalledTimes(2);
  });
});

describe('dispose', () => {
  it('stops the slow search too', () => {
    const { client } = boot();
    vi.advanceTimersByTime(HOST_WAIT_MS + 100);
    client.dispose();
    hostArrives();
    vi.advanceTimersByTime(HOST_SLOW_POLL_MS * 2);
    win.dispatchEvent(new Event('load'));
    expect(sent).toEqual([]);
  });

  it('stops looking for the host and listening to it', () => {
    const onPause = vi.fn();
    const { client } = boot({ onPause });
    client.dispose();
    hostArrives();
    vi.advanceTimersByTime(1_000);
    expect(sent).toEqual([]);
    send('game.init', { hi: 0, sound: true });
    expect(client.init).toBeNull();
  });
});
