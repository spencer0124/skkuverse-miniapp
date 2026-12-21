import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, Haptic, MiniappError, Viewport } from '../src';
import { HOST_WAIT_MS } from '../src/watch-host';
import { createFakeHost, IPHONE_VIEWPORT, type FakeHost, type FakeHostOptions } from '../src/testing';
import { MESSAGE_EVENT } from '../src/protocol';
import { channel, handshake, listenerCount, onReadyChange } from '../src/transport';

type Page = EventTarget & Record<string, unknown>;
let win: Page;
let hosts: FakeHost[];

beforeEach(() => {
  win = new EventTarget() as Page;
  hosts = [];
  vi.stubGlobal('window', win);
});

afterEach(() => {
  for (const host of hosts) host.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function app(options: FakeHostOptions = {}): FakeHost {
  const host = createFakeHost({ viewport: IPHONE_VIEWPORT, ...options, manifest: { presentation: 'shell', capabilities: ['haptic'], ...options.manifest } });
  hosts.push(host);
  return host;
}

const rejection = (promise: Promise<unknown>) => promise.then(() => undefined, (caught: unknown) => caught);

describe('App.ready', () => {
  it('resolves once the host object is there, tells the app the page has rendered, and opens the calls', async () => {
    const host = app();
    host.install();
    const info = await App.ready();
    expect(info).toMatchObject({ inApp: true, protocol: 3, capabilities: { haptic: 'granted', link: 'not_declared' } });
    expect(host.methods()).toEqual(['app.ready']);
    expect(() => Haptic.impact('light')).not.toThrow();
  });

  it('sends app.ready whatever the manifest declares: no capability gates it', async () => {
    const host = app({ manifest: { capabilities: [] } });
    host.install();
    await App.ready();
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('resolves when the app injects the host late, as it does on a replaced Android document', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 4_000 });
    host.install();
    const settled = vi.fn();
    const ready = App.ready().then(settled);

    await vi.advanceTimersByTimeAsync(3_900);
    expect(settled).not.toHaveBeenCalled();
    expect(host.methods()).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    await ready;
    expect(settled).toHaveBeenCalledWith(expect.objectContaining({ inApp: true }));
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('rejects with unsupported after the bounded wait when no host ever appears, as in a plain browser', async () => {
    vi.useFakeTimers();
    let settled = false;
    const outcome = rejection(App.ready()).then((caught) => {
      settled = true;
      return caught;
    });

    await vi.advanceTimersByTimeAsync(HOST_WAIT_MS - 100);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    const caught = await outcome;
    expect(caught).toBeInstanceOf(MiniappError);
    expect(caught).toMatchObject({ code: 'unsupported' });
  });

  it('takes its wait from waitMs', async () => {
    vi.useFakeTimers();
    const outcome = rejection(App.ready({ waitMs: 500 }));
    await vi.advanceTimersByTimeAsync(600);
    expect(await outcome).toMatchObject({ code: 'unsupported' });
  });

  it('looks again when called again after it rejected, and resolves once the host is there', async () => {
    vi.useFakeTimers();
    const host = app();
    const first = rejection(App.ready({ waitMs: 200 }));
    await vi.advanceTimersByTimeAsync(300);
    await first;
    host.install();
    await expect(App.ready()).resolves.toMatchObject({ inApp: true });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('is one handshake per page: callers share the promise, and app.ready goes out once', async () => {
    const host = app();
    host.install();
    const first = App.ready();
    const second = App.ready();
    expect(second).toBe(first);
    await first;
    expect(App.ready()).toBe(first);
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('leaves every other call throwing not_ready until it resolves, with a host or without one', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 1_000 });
    host.install();
    const ready = App.ready();
    expect(() => Haptic.impact('light')).toThrow(expect.objectContaining({ code: 'not_ready' }));
    expect(() => App.close()).toThrow(expect.objectContaining({ code: 'not_ready' }));
    await vi.advanceTimersByTimeAsync(1_100);
    await ready;
    expect(() => Haptic.impact('light')).not.toThrow();
  });
});

describe('App.canClose', () => {
  it('is false outside the app and before ready() resolves, and true once it has, with no capability declared', async () => {
    vi.useFakeTimers();
    expect(App.canClose()).toBe(false);
    const host = app({ manifest: { capabilities: [] }, hostDelayMs: 1_000 });
    host.install();
    const ready = App.ready();
    await vi.advanceTimersByTimeAsync(900);
    expect(App.canClose()).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    await ready;
    expect(App.canClose()).toBe(true);
    expect(() => App.close()).not.toThrow();
    expect(host.methods()).toEqual(['app.ready', 'app.close']);
  });

  it('turns on for a host that came after ready() gave up', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 15_000 });
    host.install();
    const outcome = rejection(App.ready());
    await vi.advanceTimersByTimeAsync(HOST_WAIT_MS + 100);
    await outcome;
    expect(App.canClose()).toBe(false);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(App.canClose()).toBe(true);
  });
});

describe('a host that comes after ready() gave up', () => {
  async function giveUp(options?: Parameters<typeof App.ready>[0]) {
    const outcome = rejection(App.ready(options));
    await vi.advanceTimersByTimeAsync((options?.waitMs ?? HOST_WAIT_MS) + 100);
    expect(await outcome).toMatchObject({ code: 'unsupported' });
  }

  it('is connected by the SDK itself: app.ready goes out, the calls open and the page is told', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 15_000 });
    host.install();
    const told = vi.fn();
    onReadyChange(told);
    await giveUp();
    expect(App.info().inApp).toBe(false);
    expect(Haptic.isSupported()).toBe(false);
    expect(told).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(5_000);
    expect(host.methods()).toEqual(['app.ready']);
    expect(App.info().inApp).toBe(true);
    expect(Haptic.isSupported()).toBe(true);
    expect(told).toHaveBeenCalledOnce();
    expect(() => Haptic.impact('light')).not.toThrow();
  });

  it('resolves a later App.ready() with the info of the host that came, and sends app.ready once', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 15_000 });
    host.install();
    await giveUp();
    await vi.advanceTimersByTimeAsync(5_000);

    const later = App.ready();
    await expect(later).resolves.toMatchObject({ inApp: true, capabilities: { haptic: 'granted' } });
    expect(App.ready()).toBe(later);
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('resolves an App.ready() still waiting when the host comes', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 15_000 });
    host.install();
    await giveUp();
    const pending = App.ready();
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(pending).resolves.toMatchObject({ inApp: true });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('tells the host the page handles the back button, before app.ready, as a host that came in time is told', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 15_000 });
    host.install();
    App.subscribe('app.back', () => {});
    await giveUp();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(host.messages).toEqual([
      { method: 'app.interceptBack', params: { enabled: true } },
      { method: 'app.ready', params: {} },
    ]);
  });

  it('delivers what the host held, in order, once it is connected', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 15_000 });
    host.install();
    const seen: boolean[] = [];
    App.subscribe('app.visibility', ({ visible }) => seen.push(visible));
    await giveUp();
    await vi.advanceTimersByTimeAsync(5_000);
    host.visibility(false);
    host.visibility(true);
    expect(seen).toEqual([false, true]);
  });

  it('keeps one search going, and a later call takes it over instead of adding a second', async () => {
    vi.useFakeTimers();
    await giveUp();
    expect(vi.getTimerCount()).toBe(1);
    const again = rejection(App.ready({ waitMs: 200 }));
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(await again).toMatchObject({ code: 'unsupported' });
    expect(vi.getTimerCount()).toBe(1);
  });

  it('looks in the background after a wait of zero too, and connects a host that comes later', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 2_000 });
    host.install();
    expect(await rejection(App.ready({ waitMs: 0 }))).toMatchObject({ code: 'unsupported' });
    expect(vi.getTimerCount()).toBe(2);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(host.methods()).toEqual(['app.ready']);
    expect(Haptic.isSupported()).toBe(true);
  });

  it('stops looking once it is connected', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 15_000 });
    host.install();
    await giveUp();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('surfaces a handshake that cannot be sent, and leaves the next App.ready() to try again', async () => {
    vi.useFakeTimers();
    let channel: unknown;
    let broken = true;
    Object.defineProperty(win, 'ReactNativeWebView', {
      configurable: true,
      get: () =>
        broken && channel !== undefined
          ? {
              postMessage() {
                throw new Error('the web view is gone');
              },
            }
          : channel,
      set: (value) => {
        channel = value;
      },
    });
    const host = app({ hostDelayMs: 15_000 });
    host.install();
    const surfaced: unknown[] = [];
    const queue = vi.spyOn(globalThis, 'queueMicrotask').mockImplementation((task) => {
      try {
        task();
      } catch (error) {
        surfaced.push(error);
      }
    });
    const told = vi.fn();
    onReadyChange(told);
    await giveUp();
    await vi.advanceTimersByTimeAsync(5_000);
    queue.mockRestore();

    expect(surfaced).toEqual([expect.objectContaining({ name: 'MiniappError', code: 'internal' })]);
    expect(told).not.toHaveBeenCalled();
    expect(Haptic.isSupported()).toBe(false);

    broken = false;
    await expect(App.ready()).resolves.toMatchObject({ inApp: true });
    expect(told).toHaveBeenCalledOnce();
  });
});

describe('handshake', () => {
  it('opens the calls and listens for the host before its sends run, because the host delivers what it held while it takes app.ready', () => {
    let openDuringSends: boolean | undefined;

    handshake(() => {
      openDuringSends = channel().gateOpen;
      win.dispatchEvent(new CustomEvent(MESSAGE_EVENT, { detail: { event: 'ads.availability', data: { placement: 'revive', available: true } } }));
    });

    expect(openDuringSends).toBe(true);
    expect(channel().adsAvailable.get('revive')).toBe(true);
  });
});

describe('the readiness signal', () => {
  it('tells a listener once, when ready() resolves, and not before', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 1_000 });
    host.install();
    const told = vi.fn();
    onReadyChange(told);
    const ready = App.ready();
    await vi.advanceTimersByTimeAsync(900);
    expect(told).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    await ready;
    expect(told).toHaveBeenCalledOnce();
    await App.ready();
    expect(told).toHaveBeenCalledOnce();
  });

  it('stops telling a listener that unsubscribed', async () => {
    const host = app();
    host.install();
    const told = vi.fn();
    onReadyChange(told)();
    await App.ready();
    expect(told).not.toHaveBeenCalled();
  });

  it('says nothing and leaves the calls off when the handshake cannot be sent, and tells the next attempt', async () => {
    const host = app();
    host.install();
    const sent = win.ReactNativeWebView as { postMessage(message: string): void };
    win.ReactNativeWebView = {
      postMessage() {
        throw new Error('the web view is gone');
      },
    };
    const told = vi.fn();
    onReadyChange(told);

    expect(await rejection(App.ready())).toMatchObject({ name: 'MiniappError', code: 'internal' });
    expect(told).not.toHaveBeenCalled();
    expect(() => Haptic.impact('light')).toThrow(expect.objectContaining({ code: 'not_ready' }));
    expect(Haptic.isSupported()).toBe(false);

    win.ReactNativeWebView = sent;
    await expect(App.ready()).resolves.toMatchObject({ inApp: true });
    expect(told).toHaveBeenCalledOnce();
    expect(Haptic.isSupported()).toBe(true);
  });

  it('lets one listener throw without stopping the next, and surfaces its error on a microtask', async () => {
    const host = app();
    host.install();
    const surfaced: unknown[] = [];
    const queue = vi.spyOn(globalThis, 'queueMicrotask').mockImplementation((task) => {
      try {
        task();
      } catch (error) {
        surfaced.push(error);
      }
    });
    const boom = new Error('a hook threw');
    const next = vi.fn();
    onReadyChange(() => {
      throw boom;
    });
    onReadyChange(next);
    await App.ready();
    queue.mockRestore();
    expect(next).toHaveBeenCalledOnce();
    expect(surfaced).toEqual([boom]);
  });
});

describe('events the host holds until app.ready', () => {
  it('delivers them when the page says app.ready, in the order they happened', async () => {
    const host = app();
    host.install();
    const seen: unknown[] = [];
    App.subscribe('app.visibility', (data) => seen.push(['visibility', data.visible]));
    Viewport.subscribe((viewport) => seen.push(['viewport', viewport.chrome]));

    host.visibility(false);
    host.setViewport({ ...IPHONE_VIEWPORT, chrome: 'opaque' });
    host.visibility(true);
    expect(seen).toEqual([]);
    expect(host.log.some((entry) => entry.from === 'host')).toBe(false);

    await App.ready();
    expect(seen).toEqual([['visibility', false], ['viewport', 'opaque'], ['visibility', true]]);
    host.visibility(false);
    expect(seen.at(-1)).toEqual(['visibility', false]);
  });

  it('does not lose an app.back pressed once the host has the interception and not yet app.ready', async () => {
    const host = app();
    host.install();
    const back = vi.fn();
    App.subscribe('app.back', back);
    const pressed: boolean[] = [];
    host.onMessage((message) => {
      if (message !== null && 'method' in message && message.method === 'app.ready') pressed.push(host.back());
    });

    await App.ready();
    expect(pressed).toEqual([true]);
    expect(back).toHaveBeenCalledOnce();
  });

  it('leaves an app.back pressed before the page said app.ready to the host: the page has not said it handles the button', async () => {
    const host = app();
    host.install();
    const back = vi.fn();
    App.subscribe('app.back', back);

    expect(host.back()).toBe(false);
    await App.ready();
    expect(back).not.toHaveBeenCalled();
    expect(host.back()).toBe(true);
    expect(back).toHaveBeenCalledOnce();
  });

  it('holds them through any other message the page posts: only app.ready releases them', async () => {
    const host = app();
    host.install();
    const visible = vi.fn();
    App.subscribe('app.visibility', visible);
    host.visibility(false);
    (win.ReactNativeWebView as { postMessage(m: string): void }).postMessage(JSON.stringify({ method: 'analytics.track', params: { event: 'x' } }));
    expect(visible).not.toHaveBeenCalled();
  });
});

describe('back interception', () => {
  const interceptions = (host: FakeHost) =>
    host.messages.flatMap((message) =>
      message !== null && 'method' in message && message.method === 'app.interceptBack' ? [(message.params as { enabled: boolean }).enabled] : [],
    );

  it('turns on with the first app.back subscriber and off with the last', async () => {
    const host = app();
    host.install();
    await App.ready();
    expect(interceptions(host)).toEqual([]);

    const offA = App.subscribe('app.back', () => {});
    expect(interceptions(host)).toEqual([true]);
    const offB = App.subscribe('app.back', () => {});
    offA();
    expect(interceptions(host)).toEqual([true]);
    offB();
    expect(interceptions(host)).toEqual([true, false]);
    offB();
    expect(interceptions(host)).toEqual([true, false]);
  });

  it('is not turned on by any other subscription', async () => {
    const host = app();
    host.install();
    await App.ready();
    App.subscribe('app.visibility', () => {});
    Viewport.subscribe(() => {});
    expect(interceptions(host)).toEqual([]);
  });

  it('leaves the back button to the host while no one subscribes: the page hears nothing', async () => {
    const host = app();
    host.install();
    await App.ready();
    const back = vi.fn();
    expect(host.back()).toBe(false);

    const off = App.subscribe('app.back', back);
    expect(host.back()).toBe(true);
    expect(back).toHaveBeenCalledOnce();
    off();
    expect(host.back()).toBe(false);
    expect(back).toHaveBeenCalledOnce();
  });

  it('needs no capability: a page whose manifest declares nothing may intercept', async () => {
    const host = app({ manifest: { capabilities: [] } });
    host.install();
    await App.ready();
    expect(() => App.subscribe('app.back', () => {})).not.toThrow();
    expect(interceptions(host)).toEqual([true]);
  });

  it('sends nothing for a page that subscribes but never calls ready(), so the host keeps its default back', async () => {
    const host = app();
    host.install();
    const off = App.subscribe('app.back', () => {});
    off();
    App.subscribe('app.back', () => {});
    expect(host.methods()).toEqual([]);
    expect(host.back()).toBe(false);
  });

  it('announces a subscriber that came before ready() exactly once, at ready, before app.ready', async () => {
    const host = app();
    host.install();
    App.subscribe('app.back', () => {});
    App.subscribe('app.back', () => {});
    await App.ready();
    expect(host.messages).toEqual([
      { method: 'app.interceptBack', params: { enabled: true } },
      { method: 'app.ready', params: {} },
    ]);
  });

  it('announces nothing at ready when the only subscriber left before it', async () => {
    const host = app();
    host.install();
    App.subscribe('app.back', () => {})();
    await App.ready();
    expect(host.messages).toEqual([{ method: 'app.ready', params: {} }]);
  });

  it('removes the listener and rethrows when it cannot tell the host the page handles the button', async () => {
    const host = app();
    host.install();
    await App.ready();
    const sent = win.ReactNativeWebView as { postMessage(message: string): void };
    win.ReactNativeWebView = {
      postMessage() {
        throw new Error('the web view is gone');
      },
    };
    expect(() => App.subscribe('app.back', () => {})).toThrow(expect.objectContaining({ name: 'MiniappError', code: 'internal' }));
    expect(listenerCount('app.back')).toBe(0);

    win.ReactNativeWebView = sent;
    const back = vi.fn();
    App.subscribe('app.back', back);
    expect(host.back()).toBe(true);
    expect(back).toHaveBeenCalledOnce();
  });

  it('says so to a host that appears after the page subscribed, before app.ready', async () => {
    vi.useFakeTimers();
    const host = app({ hostDelayMs: 1_000 });
    host.install();
    App.subscribe('app.back', () => {});
    const ready = App.ready();
    await vi.advanceTimersByTimeAsync(1_100);
    await ready;
    expect(host.messages).toEqual([
      { method: 'app.interceptBack', params: { enabled: true } },
      { method: 'app.ready', params: {} },
    ]);
  });
});

describe('event dispatch', () => {
  it('runs every handler of an event when one throws, and surfaces the error on a microtask', async () => {
    const host = app();
    host.install();
    await App.ready();
    const surfaced: unknown[] = [];
    const queue = vi.spyOn(globalThis, 'queueMicrotask').mockImplementation((task) => {
      try {
        task();
      } catch (error) {
        surfaced.push(error);
      }
    });
    const boom = new Error('a handler threw');
    const before = vi.fn();
    const after = vi.fn();
    App.subscribe('app.visibility', before);
    App.subscribe('app.visibility', () => {
      throw boom;
    });
    App.subscribe('app.visibility', after);

    expect(() => host.visibility(false)).not.toThrow();
    queue.mockRestore();
    expect(before).toHaveBeenCalledWith({ visible: false });
    expect(after).toHaveBeenCalledWith({ visible: false });
    expect(surfaced).toEqual([boom]);
  });
});

describe('closing', () => {
  it('asks the host to close the page, with no capability', async () => {
    const host = app({ manifest: { capabilities: [] } });
    host.install();
    await App.ready();
    App.close();
    expect(host.messages.at(-1)).toEqual({ method: 'app.close', params: {} });
  });
});
