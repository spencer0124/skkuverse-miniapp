import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src';
import { bootGame, installPageGuard, type GameHandlers } from '../src/game';
import { createFakeHost, IPHONE_VIEWPORT, type FakeHost, type FakeHostOptions } from '../src/testing';
import { HOST_WAIT_MS } from '../src/watch-host';

type Page = EventTarget & Record<string, unknown>;
let win: Page;
let hosts: FakeHost[];
let stops: (() => void)[];

/** A fresh page with no host yet: a window to hold the page's listeners and the host's global. */
beforeEach(() => {
  vi.useFakeTimers();
  win = new EventTarget() as Page;
  hosts = [];
  stops = [];
  vi.stubGlobal('window', win);
});

afterEach(() => {
  for (const stop of stops) stop();
  for (const host of hosts) host.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function app(options: FakeHostOptions = {}): FakeHost {
  const host = createFakeHost({ capabilities: ['haptic'], viewport: IPHONE_VIEWPORT, ...options });
  hosts.push(host);
  return host;
}

function boot(handlers: Partial<GameHandlers> = {}) {
  const all = { onPause: vi.fn(), ...handlers };
  stops.push(bootGame(all));
  return all;
}

/** Let the page's `app.ready` go out: `bootGame` sends it once the entry module has run to its end. */
const settle = () => vi.advanceTimersByTimeAsync(0);

/** A trusted event, as the browser would deliver one. A test cannot make one otherwise. */
function trusted(type: string) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'isTrusted', { value: true });
  return event;
}

describe('the handshake', () => {
  it('sends app.ready once, and speaks no game.* message', async () => {
    const host = app();
    host.install();
    boot();
    expect(host.methods()).toEqual([]);
    await settle();
    expect(host.methods()).toEqual(['app.ready']);
    await vi.advanceTimersByTimeAsync(HOST_WAIT_MS * 2);
    expect(host.methods()).toEqual(['app.ready']);
    expect(App.info().inApp).toBe(true);
  });

  it('waits for a host that arrives late, as on a replaced Android document', async () => {
    const host = app({ hostDelayMs: 4_000 });
    host.install();
    boot();
    await vi.advanceTimersByTimeAsync(3_900);
    expect(host.methods()).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('delivers what the host held after the entry module has run, so a handler may name what the module declares below', async () => {
    const host = app();
    host.install();
    // The page was hidden while it loaded, so the host holds the event until app.ready.
    host.visibility(false);
    const calls: string[] = [];
    bootGame({ onPause: () => calls.push(`pause ${later}`) });
    const later = 'declared below bootGame';
    await settle();
    expect(calls).toEqual([`pause ${later}`]);
  });

  it('leaves a page playing on its own when no host appears, and says nothing', async () => {
    const handlers = boot({ onResume: vi.fn(), onBack: vi.fn(), onSilence: vi.fn() });
    await vi.advanceTimersByTimeAsync(HOST_WAIT_MS * 2);
    expect(App.info().inApp).toBe(false);
    for (const handler of Object.values(handlers)) expect(handler).not.toHaveBeenCalled();
  });
});

describe('visibility', () => {
  it('silences the audio and pauses when the page is hidden, then un-silences and resumes when it is shown', async () => {
    const host = app();
    host.install();
    const calls: string[] = [];
    boot({
      onPause: () => calls.push('pause'),
      onResume: () => calls.push('resume'),
      onSilence: (silent) => calls.push(`silent:${silent}`),
    });
    await settle();
    host.visibility(false);
    expect(calls).toEqual(['silent:true', 'pause']);
    host.visibility(true);
    expect(calls).toEqual(['silent:true', 'pause', 'silent:false', 'resume']);
  });

  it('acts once per change: a repeat of what it was told, or the visible page it starts as, is nothing', async () => {
    const host = app();
    host.install();
    const handlers = boot({ onResume: vi.fn(), onSilence: vi.fn() });
    await settle();
    host.visibility(true);
    expect(handlers.onResume).not.toHaveBeenCalled();
    host.visibility(false);
    host.visibility(false);
    expect(handlers.onPause).toHaveBeenCalledTimes(1);
    host.visibility(true);
    host.visibility(true);
    expect(handlers.onResume).toHaveBeenCalledTimes(1);
    expect(handlers.onSilence).toHaveBeenCalledTimes(2);
  });

  it('needs no onResume or onSilence: a page that resumes on a tap simply leaves them out', async () => {
    const host = app();
    host.install();
    const handlers = boot();
    await settle();
    expect(() => {
      host.visibility(false);
      host.visibility(true);
    }).not.toThrow();
    expect(handlers.onPause).toHaveBeenCalledTimes(1);
  });

  it('installs no DOM visibility, focus or pagehide handler: the app says when the page is hidden', () => {
    const add = vi.spyOn(win, 'addEventListener');
    boot();
    const types = add.mock.calls.map(([type]) => type);
    expect(types).not.toContain('visibilitychange');
    expect(types).not.toContain('blur');
    expect(types).not.toContain('pagehide');
  });
});

describe('back', () => {
  it('hears Android’s back button once the page passes onBack, and takes it from the host', async () => {
    const host = app();
    host.install();
    const onBack = vi.fn();
    boot({ onBack });
    await settle();
    expect(host.methods()).toEqual(['app.interceptBack', 'app.ready']);
    expect(host.back()).toBe(true);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('leaves the button to the host while the page passes no onBack', async () => {
    const host = app();
    host.install();
    boot();
    await settle();
    expect(host.methods()).toEqual(['app.ready']);
    expect(host.back()).toBe(false);
  });

  it('gives the button back when it stops', async () => {
    const host = app();
    host.install();
    const onBack = vi.fn();
    const stop = bootGame({ onPause: vi.fn(), onBack });
    await settle();
    stop();
    expect(host.methods()).toEqual(['app.interceptBack', 'app.ready', 'app.interceptBack']);
    expect(host.back()).toBe(false);
    expect(onBack).not.toHaveBeenCalled();
  });
});

describe('the page guard', () => {
  it('is installed before the game listens', () => {
    boot();
    let taps = 0;
    win.addEventListener('pointerdown', () => taps++);
    win.dispatchEvent(new Event('pointerdown', { cancelable: true }));
    expect(taps).toBe(0);
    win.dispatchEvent(trusted('pointerdown'));
    expect(taps).toBe(1);
  });

  it('is installed by installPageGuard alone, once', () => {
    installPageGuard();
    installPageGuard();
    let keys = 0;
    win.addEventListener('keydown', () => keys++);
    win.dispatchEvent(new Event('keydown'));
    win.dispatchEvent(trusted('keydown'));
    expect(keys).toBe(1);
  });
});

describe('stopping', () => {
  it('stops before app.ready goes out, and sends none', async () => {
    const host = app();
    host.install();
    const stop = bootGame({ onPause: vi.fn() });
    stop();
    await settle();
    expect(host.methods()).toEqual([]);
  });

  it('stops listening to the host', async () => {
    const host = app();
    host.install();
    const onPause = vi.fn();
    const stop = bootGame({ onPause });
    await settle();
    stop();
    host.visibility(false);
    expect(onPause).not.toHaveBeenCalled();
  });
});
