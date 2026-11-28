import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, Haptic, MiniappError, Viewport } from '../src';
import { HOST_WAIT_MS } from '../src/game';
import { createFakeHost, IPHONE_VIEWPORT, type FakeHost, type FakeHostOptions } from '../src/testing';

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
  const host = createFakeHost({ presentation: 'shell', capabilities: ['haptic'], viewport: IPHONE_VIEWPORT, ...options });
  hosts.push(host);
  return host;
}

/** What a rejected promise rejected with, without failing the test on the rejection itself. */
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
    const host = app({ capabilities: [] });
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

  it('stops looking once it has rejected, so a host that comes later hears nothing', async () => {
    vi.useFakeTimers();
    const host = app();
    const outcome = rejection(App.ready({ waitMs: 200 }));
    await vi.advanceTimersByTimeAsync(300);
    await outcome;
    expect(vi.getTimerCount()).toBe(0);
    host.install();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(host.methods()).toEqual([]);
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

  it('does not lose an app.back pressed before the page said app.ready', async () => {
    const host = app();
    host.install();
    const back = vi.fn();
    App.subscribe('app.back', back);

    expect(host.back()).toBe(true);
    expect(back).not.toHaveBeenCalled();
    await App.ready();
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
  /** The `app.interceptBack` messages the page sent, as the flags they carried. */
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

  it('needs no capability and no ready(): a page may subscribe first', async () => {
    const host = app({ capabilities: [] });
    host.install();
    expect(() => App.subscribe('app.back', () => {})).not.toThrow();
    expect(interceptions(host)).toEqual([true]);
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

describe('closing', () => {
  it('asks the host to close the page, with no capability', async () => {
    const host = app({ capabilities: [] });
    host.install();
    await App.ready();
    App.close();
    expect(host.messages.at(-1)).toEqual({ method: 'app.close', params: {} });
  });
});
