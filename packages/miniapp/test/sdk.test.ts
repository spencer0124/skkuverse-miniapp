import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canOpenMap,
  getCapabilities,
  hasCapability,
  getViewport,
  handleLinkClick,
  haptic,
  MiniappError,
  onViewportChange,
  openMapPlace,
  openUrl,
  request,
  setShell,
  share,
} from '../src';
import {
  CAPABILITIES,
  MESSAGE_EVENT,
  resolveCapabilities,
  ZERO_VIEWPORT,
  type Capability,
  type HostMessage,
  type Presentation,
  type Viewport,
} from '../src/protocol';

// One window for the whole file: the transport attaches its listener once.
// Each case sets up the slice the app or a browser would present.
const win = Object.assign(new EventTarget(), {} as Record<string, unknown>);
vi.stubGlobal('window', win);

let sent: Record<string, unknown>[] = [];
const VIEWPORT: Viewport = {
  safeArea: { top: 47, bottom: 34, left: 0, right: 0 },
  contentSafeArea: { top: 0, bottom: 0, left: 0, right: 0 },
  chrome: 'glass',
};

/** The app's host object: `declared` is what the manifest names, `unsupported` what this host cannot serve. */
function inApp(declared: Capability[], { unsupported = [], presentation = 'shell' }: { unsupported?: Capability[]; presentation?: Presentation } = {}) {
  const supported = CAPABILITIES.filter((capability) => !unsupported.includes(capability));
  win.ReactNativeWebView = { postMessage: (s: string) => sent.push(JSON.parse(s)) };
  win.skkuverse = {
    protocol: 3,
    presentation,
    capabilities: resolveCapabilities(declared, supported),
    getViewport: () => VIEWPORT,
    receive: (json: string) => win.dispatchEvent(new CustomEvent(MESSAGE_EVENT, { detail: JSON.parse(json) })),
  };
}

function inBrowser() {
  delete win.ReactNativeWebView;
  delete win.skkuverse;
  win.open = vi.fn();
}

function deliver(message: HostMessage) {
  (win.skkuverse as { receive(json: string): void }).receive(JSON.stringify(message));
}

beforeEach(() => {
  sent = [];
  inBrowser();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('capabilities', () => {
  it('grants nothing in a browser', () => {
    const { inApp: inside, protocol, capabilities } = getCapabilities();
    expect(inside).toBe(false);
    expect(protocol).toBe(0);
    expect(new Set(Object.values(capabilities))).toEqual(new Set(['unsupported']));
    expect(hasCapability('haptic')).toBe(false);
    expect(getViewport()).toEqual(ZERO_VIEWPORT);
  });

  it('reads what the app says about each capability', () => {
    inApp(['haptic', 'map', 'share'], { unsupported: ['share'] });
    expect(getCapabilities().protocol).toBe(3);
    expect(getCapabilities().capabilities).toMatchObject({ haptic: 'granted', map: 'granted', share: 'unsupported', link: 'not_declared' });
    expect(hasCapability('map')).toBe(true);
    expect(hasCapability('share')).toBe(false);
    expect(canOpenMap()).toBe(true);
    expect(getViewport()).toEqual(VIEWPORT);
  });

  it('is not fooled by a lone ReactNativeWebView', () => {
    win.ReactNativeWebView = { postMessage: () => {} };
    expect(getCapabilities().inApp).toBe(false);
  });

  it('takes a host object of another protocol version for no host', () => {
    win.ReactNativeWebView = { postMessage: () => {} };
    win.skkuverse = { protocol: 1, capabilities: ['haptic.impact'], getViewport: () => VIEWPORT, receive: () => {} };
    expect(getCapabilities().inApp).toBe(false);
    win.skkuverse = { protocol: 3, presentation: 'shell', capabilities: { haptic: 'granted' }, getViewport: () => VIEWPORT, receive: () => {} };
    expect(getCapabilities().inApp).toBe(false);
  });
});

describe('notifications', () => {
  it('sends only granted methods', () => {
    inApp(['haptic', 'link', 'shell']);
    haptic('heavy');
    openMapPlace('event:42');
    openUrl('https://open.spotify.com/track/x', { appUrl: 'spotify:track:x' });
    setShell({ statusBar: 'light' });
    expect(sent).toEqual([
      { method: 'haptic.impact', params: { style: 'heavy' } },
      { method: 'link.open', params: { url: 'https://open.spotify.com/track/x', appUrl: 'spotify:track:x' } },
      { method: 'shell.set', params: { statusBar: 'light' } },
    ]);
  });

  it('falls back in a browser', () => {
    const vibrate = vi.fn();
    vi.stubGlobal('navigator', { vibrate });
    haptic('heavy');
    haptic('heavy', { vibrate: 40 });
    expect(vibrate).toHaveBeenCalledTimes(1);
    openUrl('https://example.com');
    expect(win.open).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,noreferrer');
    const preventDefault = vi.fn();
    handleLinkClick({ preventDefault }, 'https://example.com');
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it('takes over a link inside the app', () => {
    inApp(['link']);
    const preventDefault = vi.fn();
    handleLinkClick({ preventDefault }, 'https://example.com');
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(sent).toEqual([{ method: 'link.open', params: { url: 'https://example.com' } }]);
  });
});

describe('requests', () => {
  const call = (options?: Parameters<typeof request>[2]) => request('backend.call', { fn: 'echo', data: { n: 1 } }, options);

  it('rejects before sending, with the state the host reports', async () => {
    await expect(call()).rejects.toMatchObject({ name: 'MiniappError', code: 'unsupported' });
    inApp(['haptic']);
    await expect(call()).rejects.toMatchObject({ code: 'not_declared' });
    inApp(['backend'], { unsupported: ['backend'] });
    await expect(call()).rejects.toMatchObject({ code: 'unsupported' });
    inApp([], { unsupported: ['backend'] });
    await expect(call()).rejects.toMatchObject({ code: 'not_declared' });
    expect(sent).toEqual([]);
  });

  it('sends a granted request with the id the answer will carry', async () => {
    inApp(['backend']);
    void call({ timeoutMs: 1 }).catch(() => {});
    expect(sent).toEqual([{ id: expect.stringMatching(/^r\d+-/), method: 'backend.call', params: { fn: 'echo', data: { n: 1 } } }]);
  });

  it('pairs a response with its request by id, and carries the error data', async () => {
    inApp(['backend']);
    const a = call();
    const b = call();
    const [first, second] = sent as { id: string }[];
    deliver({ id: second!.id, ok: true, result: 'two' });
    deliver({ id: first!.id, ok: false, error: { code: 'backend', message: 'no', data: { code: 'permission-denied' } } });
    await expect(b).resolves.toBe('two');
    await expect(a).rejects.toMatchObject({ code: 'backend', data: { code: 'permission-denied' } });
  });

  it('times out after the timeout it was given', async () => {
    vi.useFakeTimers();
    inApp(['backend']);
    const p = call({ timeoutMs: 50 });
    vi.advanceTimersByTime(60);
    await expect(p).rejects.toMatchObject({ code: 'timeout' });
  });

  it("times out after the method's own timeout when it is given none", async () => {
    vi.useFakeTimers();
    inApp(['backend']);
    const settled = vi.fn();
    void call().catch(settled);
    vi.advanceTimersByTime(74_999);
    expect(settled).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    await Promise.resolve();
    expect(settled).toHaveBeenCalledWith(expect.objectContaining({ code: 'timeout' }));
  });
});

describe('events', () => {
  it('delivers viewport changes to subscribers', () => {
    inApp([]);
    const seen: Viewport[] = [];
    const off = onViewportChange((v) => seen.push(v));
    const next = { ...VIEWPORT, chrome: 'opaque' as const };
    deliver({ event: 'viewport.changed', data: next });
    off();
    deliver({ event: 'viewport.changed', data: VIEWPORT });
    expect(seen).toEqual([next]);
  });
});

describe('share', () => {
  const link = { url: 'https://skkuverse.com/p/m/booth-box/r/a', text: '뽑혔어요' };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal('window', win);
  });

  it('asks the app for its sheet when granted', async () => {
    inApp(['share']);
    await expect(share(link)).resolves.toBe('shared');
    expect(sent).toEqual([{ method: 'share.open', params: link }]);
  });

  it("uses the browser's sheet, and reports a dismissal", async () => {
    const nav = { share: vi.fn().mockResolvedValueOnce(undefined), clipboard: { writeText: vi.fn() } };
    vi.stubGlobal('navigator', nav);
    await expect(share(link)).resolves.toBe('shared');
    expect(nav.share).toHaveBeenCalledWith(link);
    nav.share.mockRejectedValueOnce(Object.assign(new Error('no'), { name: 'AbortError' }));
    await expect(share(link)).resolves.toBe('cancelled');
    expect(nav.clipboard.writeText).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('copies when there is no sheet, or the sheet refuses', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(share(link)).resolves.toBe('copied');
    expect(writeText).toHaveBeenLastCalledWith(`${link.text}\n${link.url}`);

    vi.stubGlobal('navigator', {
      share: vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'NotAllowedError' })),
      clipboard: { writeText },
    });
    await expect(share({ url: link.url })).resolves.toBe('copied');
    expect(writeText).toHaveBeenLastCalledWith(link.url);
  });

  it('fails what the app would drop, and drops an empty message', async () => {
    inApp(['share']);
    await expect(share({ url: 'skkuverse:///m/x' })).resolves.toBe('failed');
    await expect(share({ url: link.url, text: 'x'.repeat(513) })).resolves.toBe('failed');
    await expect(share({ url: link.url, text: '' })).resolves.toBe('shared');
    expect(sent).toEqual([{ method: 'share.open', params: { url: link.url } }]);
  });

  it('fails when nothing works', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    await expect(share(link)).resolves.toBe('failed');
  });
});
