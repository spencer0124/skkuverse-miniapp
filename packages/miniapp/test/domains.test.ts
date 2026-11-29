import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Analytics, App, CampusMap, Haptic, Link, Miniapp, MiniappError, Share, Shell, Viewport } from '../src';
import type { Capability, Viewport as ViewportState } from '../src/protocol';
import { createFakeHost, IPHONE_VIEWPORT, type FakeHost, type FakeHostOptions } from '../src/testing';

// The page and the app meet through the fake host, which runs the app's real bootstrap and parses what the page
// posts. Each case gets a window of its own: the transport keeps its state per window.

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

const EVERY: readonly Capability[] = ['haptic', 'link', 'map', 'miniapp', 'share', 'analytics', 'shell'];

/** The app hosting a shell page that declares `capabilities`, and the page past its handshake unless it says not. */
async function inApp(options: FakeHostOptions = {}, { readied = true }: { readied?: boolean } = {}) {
  const host = createFakeHost({ viewport: IPHONE_VIEWPORT, ...options, manifest: { presentation: 'shell', capabilities: EVERY, ...options.manifest } });
  hosts.push(host);
  host.install();
  if (readied) await App.ready();
  return host;
}

const error = (call: () => unknown): MiniappError => {
  try {
    call();
  } catch (caught) {
    return caught as MiniappError;
  }
  throw new Error('the call did not throw');
};

describe('the gate', () => {
  it('throws not_ready for a call made before ready() resolves, and posts nothing', async () => {
    const host = await inApp({}, { readied: false });
    const thrown = error(() => Haptic.impact('light'));
    expect(thrown).toBeInstanceOf(MiniappError);
    expect(thrown).toMatchObject({ name: 'MiniappError', code: 'not_ready' });
    expect(host.methods()).toEqual([]);
    await App.ready();
    expect(() => Haptic.impact('light')).not.toThrow();
  });

  it('throws not_declared for a capability the manifest does not declare, and posts nothing', async () => {
    const host = await inApp({ manifest: { capabilities: ['haptic'] } });
    expect(error(() => Link.open('https://example.com'))).toMatchObject({ code: 'not_declared' });
    expect(error(() => Share.open({ url: 'https://example.com' }))).toMatchObject({ code: 'not_declared' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('throws unsupported for a capability the manifest declares and this app cannot serve', async () => {
    const host = await inApp({ manifest: { capabilities: ['haptic', 'share'] }, unsupported: ['share'] });
    expect(error(() => Share.open({ url: 'https://example.com' }))).toMatchObject({ code: 'unsupported' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('says not_declared when the capability is both undeclared and unsupported', async () => {
    await inApp({ manifest: { capabilities: [] }, unsupported: ['share'] });
    expect(error(() => Share.open({ url: 'https://example.com' }))).toMatchObject({ code: 'not_declared' });
  });

  it('posts exactly one message for a supported call', async () => {
    const host = await inApp();
    Haptic.impact('heavy');
    expect(host.methods()).toEqual(['app.ready', 'haptic.impact']);
    expect(host.messages.at(-1)).toEqual({ method: 'haptic.impact', params: { style: 'heavy' } });
  });

  it('maps each domain call to one registry method and sends nothing else', async () => {
    const host = await inApp();
    Haptic.impact('light');
    Link.open('https://example.com', { appUrl: 'spotify:track:1' });
    CampusMap.openPlace('event:42');
    Miniapp.open('mukja/menu');
    Share.open({ url: 'https://skkuverse.com/p/m/x', text: 'hi' });
    Analytics.track('spin', { n: 1 });
    Shell.set({ statusBar: 'light' });
    App.close();
    expect(host.messages).toEqual([
      { method: 'app.ready', params: {} },
      { method: 'haptic.impact', params: { style: 'light' } },
      { method: 'link.open', params: { url: 'https://example.com', appUrl: 'spotify:track:1' } },
      { method: 'map.openPlace', params: { place: 'event:42' } },
      { method: 'miniapp.open', params: { target: 'mukja/menu' } },
      { method: 'share.open', params: { url: 'https://skkuverse.com/p/m/x', text: 'hi' } },
      { method: 'analytics.track', params: { event: 'spin', params: { n: 1 } } },
      { method: 'shell.set', params: { statusBar: 'light' } },
      { method: 'app.close', params: {} },
    ]);
  });

  it('refuses params the method refuses before they leave the page: invalid_params, nothing posted', async () => {
    const host = await inApp();
    expect(error(() => Share.open({ url: 'skkuverse:///m/x' }))).toMatchObject({ code: 'invalid_params' });
    expect(error(() => Haptic.impact('huge' as never))).toMatchObject({ code: 'invalid_params' });
    expect(error(() => CampusMap.openPlace(''))).toMatchObject({ code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('refuses params over the method limit, counted in UTF-8 bytes, before they leave the page', async () => {
    const host = await inApp();
    expect(error(() => Analytics.track('spin', { blob: 'x'.repeat(2_048) }))).toMatchObject({ code: 'invalid_params' });
    // 700 characters of 가 are under 2,048 characters and over 2,048 bytes.
    expect(error(() => Analytics.track('spin', { blob: '가'.repeat(700) }))).toMatchObject({ code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('refuses params that cannot be serialized: a BigInt, or an object that refers to itself', async () => {
    const host = await inApp();
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    expect(error(() => Analytics.track('spin', { n: 1n }))).toMatchObject({ code: 'invalid_params' });
    expect(error(() => Analytics.track('spin', loop))).toMatchObject({ code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('sends what the guard rebuilt, so a field the method does not take never reaches the host', async () => {
    const host = await inApp();
    Share.open({ url: 'https://skkuverse.com/p/m/x', text: 'hi', stray: 1 } as never);
    expect(host.messages.at(-1)).toEqual({ method: 'share.open', params: { url: 'https://skkuverse.com/p/m/x', text: 'hi' } });
  });

  it('drops an empty share message instead of refusing the share', async () => {
    const host = await inApp();
    Share.open({ url: 'https://skkuverse.com/p/m/x', text: '' });
    expect(host.messages.at(-1)).toEqual({ method: 'share.open', params: { url: 'https://skkuverse.com/p/m/x' } });
  });
});

describe('outside the app', () => {
  it('reports every domain unsupported, and refuses every call', () => {
    for (const domain of [App, Haptic, Link, CampusMap, Miniapp, Share, Analytics, Shell, Viewport]) {
      expect(domain.isSupported()).toBe(false);
    }
    expect(App.info()).toMatchObject({ inApp: false, protocol: 0 });
    expect(Viewport.get()).toEqual({ safeArea: expect.anything(), contentSafeArea: expect.anything(), chrome: 'opaque' });
    expect(error(() => Haptic.impact('light'))).toMatchObject({ code: 'not_ready' });
  });

  it('is not fooled by a lone ReactNativeWebView', () => {
    win.ReactNativeWebView = { postMessage: () => {} };
    expect(App.isSupported()).toBe(false);
  });

  it('takes a host object of another protocol version for no host', () => {
    win.ReactNativeWebView = { postMessage: () => {} };
    win.skkuverse = { protocol: 1, capabilities: ['haptic.impact'], getViewport: () => IPHONE_VIEWPORT, receive: () => {} };
    expect(App.isSupported()).toBe(false);
    win.skkuverse = { protocol: 'three', presentation: 'shell', capabilities: {}, getViewport: () => IPHONE_VIEWPORT, receive: () => {} };
    expect(App.isSupported()).toBe(false);
    win.skkuverse = { protocol: 3, presentation: 'window', capabilities: {}, getViewport: () => IPHONE_VIEWPORT, receive: () => {} };
    expect(App.isSupported()).toBe(false);
  });

  it.each([
    ['no map', undefined],
    ['a null map', null],
    ['a string', 'granted'],
    ['a number', 42],
    ['a list', ['haptic']],
  ])('takes a host whose capabilities are %s for no host', (_label, capabilities) => {
    win.ReactNativeWebView = { postMessage: () => {} };
    win.skkuverse = { protocol: 3, presentation: 'shell', capabilities, getViewport: () => IPHONE_VIEWPORT, receive: () => {} };
    expect(App.isSupported()).toBe(false);
    expect(App.info()).toMatchObject({ inApp: false, protocol: 0 });
  });
});

describe('a host older than the SDK', () => {
  /** The host object an app injects when it has never heard of the newer capabilities: its map names only what it knows. */
  function olderHost(capabilities: unknown) {
    const posted: { method?: string }[] = [];
    win.ReactNativeWebView = { postMessage: (raw: string) => posted.push(JSON.parse(raw)) };
    win.skkuverse = { protocol: 3, presentation: 'shell', capabilities, getViewport: () => IPHONE_VIEWPORT, receive: () => {} };
    return posted;
  }

  it('is still a host when its map leaves a capability out, and reads that capability as unsupported', async () => {
    const posted = olderHost({ haptic: 'granted', share: 'unsupported' });
    expect(App.isSupported()).toBe(true);
    const info = await App.ready();
    expect(info).toMatchObject({ inApp: true, protocol: 3 });
    expect(info.capabilities).toEqual({
      haptic: 'granted',
      link: 'unsupported',
      map: 'unsupported',
      miniapp: 'unsupported',
      share: 'unsupported',
      analytics: 'unsupported',
      shell: 'unsupported',
      backend: 'unsupported',
      'ads.rewarded': 'unsupported',
      leaderboard: 'unsupported',
    });

    expect(Haptic.isSupported()).toBe(true);
    expect(Link.isSupported()).toBe(false);
    Haptic.impact('light');
    expect(error(() => Link.open('https://example.com'))).toMatchObject({ name: 'MiniappError', code: 'unsupported' });
    expect(error(() => CampusMap.openPlace('event:1'))).toMatchObject({ code: 'unsupported' });
    expect(posted.map((message) => message.method)).toEqual(['app.ready', 'haptic.impact']);
  });

  it('is still a host with an empty map: every capability is unsupported, and the handshake still goes out', async () => {
    const posted = olderHost({});
    await expect(App.ready()).resolves.toMatchObject({ inApp: true });
    for (const domain of [Haptic, Link, CampusMap, Miniapp, Share, Analytics, Shell]) expect(domain.isSupported()).toBe(false);
    expect(App.isSupported()).toBe(true);
    expect(posted.map((message) => message.method)).toEqual(['app.ready']);
  });

  it('reads a state it does not know as unsupported, and still serves the capabilities that are well formed', async () => {
    const posted = olderHost({ haptic: 'granted', link: 'maybe', map: 7, miniapp: null, share: {}, analytics: 'GRANTED', shell: true });
    const info = await App.ready();
    expect(info.capabilities).toMatchObject({
      haptic: 'granted',
      link: 'unsupported',
      map: 'unsupported',
      miniapp: 'unsupported',
      share: 'unsupported',
      analytics: 'unsupported',
      shell: 'unsupported',
    });
    expect(Link.isSupported()).toBe(false);
    expect(error(() => Share.open({ url: 'https://example.com' }))).toMatchObject({ code: 'unsupported' });
    Haptic.impact('light');
    expect(posted.map((message) => message.method)).toEqual(['app.ready', 'haptic.impact']);
  });

  it('keeps not_declared as it is, and does not read it as unsupported', async () => {
    olderHost({ haptic: 'granted', link: 'not_declared' });
    await App.ready();
    expect(error(() => Link.open('https://example.com'))).toMatchObject({ code: 'not_declared' });
  });
});

describe('isSupported', () => {
  it('is true only for a capability whose state is granted', async () => {
    await inApp({ manifest: { capabilities: ['haptic', 'share', 'map'] }, unsupported: ['share'] });
    expect(Haptic.isSupported()).toBe(true);
    expect(CampusMap.isSupported()).toBe(true);
    expect(Share.isSupported()).toBe(false);
    expect(Link.isSupported()).toBe(false);
    expect(Miniapp.isSupported()).toBe(false);
    expect(Analytics.isSupported()).toBe(false);
    expect(Shell.isSupported()).toBe(false);
  });

  it('is true for App and Viewport inside the app, whatever the manifest declares', async () => {
    await inApp({ manifest: { capabilities: [] } });
    expect(App.isSupported()).toBe(true);
    expect(Viewport.isSupported()).toBe(true);
  });

  it('means callable now: false for every gated domain until ready() resolves, then the capability state', async () => {
    const host = await inApp({ manifest: { capabilities: ['haptic', 'share', 'map'] }, unsupported: ['share'] }, { readied: false });
    const gated = [Haptic, Link, CampusMap, Miniapp, Share, Analytics, Shell];
    for (const domain of gated) expect(domain.isSupported()).toBe(false);
    expect(error(() => Haptic.impact('light'))).toMatchObject({ code: 'not_ready' });

    await App.ready();
    expect(Haptic.isSupported()).toBe(true);
    expect(CampusMap.isSupported()).toBe(true);
    expect(Share.isSupported()).toBe(false);
    expect(Link.isSupported()).toBe(false);
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('stays false for a page that never calls ready(), though the host is there and grants the capability', async () => {
    await inApp({ manifest: { capabilities: ['haptic'] } }, { readied: false });
    expect(Haptic.isSupported()).toBe(false);
    expect(error(() => Haptic.impact('light'))).toMatchObject({ code: 'not_ready' });
  });

  it('is true for App and Viewport as soon as the host is there, which is what ready() and the viewport read need', async () => {
    await inApp({ manifest: { capabilities: [] } }, { readied: false });
    expect(App.isSupported()).toBe(true);
    expect(Viewport.isSupported()).toBe(true);
    expect(Viewport.get()).toEqual(IPHONE_VIEWPORT);
  });
});

describe('Link.handleClick', () => {
  it('takes the tap for the app and opens the link', async () => {
    const host = await inApp();
    const preventDefault = vi.fn();
    Link.handleClick({ preventDefault }, 'https://example.com');
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(host.messages.at(-1)).toEqual({ method: 'link.open', params: { url: 'https://example.com' } });
  });

  it("leaves the anchor to the browser when the app does not open links for the page", async () => {
    const host = await inApp({ manifest: { capabilities: ['haptic'] } });
    const preventDefault = vi.fn();
    Link.handleClick({ preventDefault }, 'https://example.com');
    expect(preventDefault).not.toHaveBeenCalled();
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('leaves the anchor to the browser outside the app', () => {
    const preventDefault = vi.fn();
    Link.handleClick({ preventDefault }, 'https://example.com');
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it('leaves the anchor to the browser before ready() resolves, and throws nothing', async () => {
    const host = await inApp({}, { readied: false });
    const preventDefault = vi.fn();
    expect(() => Link.handleClick({ preventDefault }, 'https://example.com')).not.toThrow();
    expect(preventDefault).not.toHaveBeenCalled();
    expect(host.methods()).toEqual([]);

    await App.ready();
    Link.handleClick({ preventDefault }, 'https://example.com');
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(host.messages.at(-1)).toEqual({ method: 'link.open', params: { url: 'https://example.com' } });
  });
});

describe('subscribe', () => {
  it('delivers a viewport change to a subscriber until it unsubscribes', async () => {
    const host = await inApp();
    const seen: ViewportState[] = [];
    const off = Viewport.subscribe((viewport) => seen.push(viewport));
    const next: ViewportState = { ...IPHONE_VIEWPORT, chrome: 'opaque' };
    host.setViewport(next);
    off();
    host.setViewport(IPHONE_VIEWPORT);
    expect(seen).toEqual([next]);
    expect(Viewport.get()).toEqual(IPHONE_VIEWPORT);
  });

  it('delivers app.back and app.visibility to a subscriber, and stops when it unsubscribes', async () => {
    const host = await inApp();
    const back = vi.fn();
    const visible = vi.fn();
    const offBack = App.subscribe('app.back', back);
    const offVisible = App.subscribe('app.visibility', visible);

    expect(host.back()).toBe(true);
    host.visibility(false);
    host.visibility(true);
    expect(back).toHaveBeenCalledTimes(1);
    expect(back).toHaveBeenCalledWith({});
    expect(visible.mock.calls).toEqual([[{ visible: false }], [{ visible: true }]]);

    offBack();
    offVisible();
    host.visibility(false);
    expect(visible).toHaveBeenCalledTimes(2);
  });

  it('keeps two subscribers of one event apart: stopping one leaves the other', async () => {
    const host = await inApp();
    const a = vi.fn();
    const b = vi.fn();
    const offA = App.subscribe('app.visibility', a);
    App.subscribe('app.visibility', b);
    offA();
    offA();
    host.visibility(false);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledOnce();
  });

  it('ignores an event whose data is malformed', async () => {
    const host = await inApp();
    const visible = vi.fn();
    const onViewport = vi.fn();
    App.subscribe('app.visibility', visible);
    Viewport.subscribe(onViewport);
    host.send('app.visibility', { visible: 'no' } as never);
    host.send('app.visibility', {} as never);
    host.send('viewport.changed', { ...IPHONE_VIEWPORT, chrome: 'sparkly' } as never);
    expect(visible).not.toHaveBeenCalled();
    expect(onViewport).not.toHaveBeenCalled();
  });

  it('rebuilds app.visibility from its one field', async () => {
    const host = await inApp();
    const visible = vi.fn();
    App.subscribe('app.visibility', visible);
    host.send('app.visibility', { visible: true, stray: 1 } as never);
    expect(visible).toHaveBeenCalledWith({ visible: true });
  });
});
