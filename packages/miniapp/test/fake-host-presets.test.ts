import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST_WAIT_MS } from '../src/game';
import { CAPABILITIES } from '../src/protocol';

type Page = EventTarget & Record<string, unknown>;
type Sdk = typeof import('../src');
type Transport = typeof import('../src/transport');
type Game = typeof import('../src/game');
type Testing = typeof import('../src/testing');

let win: Page;
let sdk: Sdk;
let transport: Transport;
let game: Game;
let testing: Testing;
let hosts: ReturnType<Testing['createFakeHost']>[];
let clients: ReturnType<Game['bootGame']>[];

// The transport attaches its window listener once per module instance, and the bootstrap defines
// `window.skkuverse` as non-configurable, so each case gets a fresh window and fresh modules.
beforeEach(async () => {
  vi.resetModules();
  win = new EventTarget() as Page;
  vi.stubGlobal('window', win);
  sdk = await import('../src');
  transport = await import('../src/transport');
  game = await import('../src/game');
  testing = await import('../src/testing');
  hosts = [];
  clients = [];
});

afterEach(() => {
  for (const host of hosts) host.dispose();
  for (const client of clients) client.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function host(options?: Parameters<Testing['createFakeHost']>[0]) {
  const created = testing.createFakeHost(options);
  hosts.push(created);
  return created;
}

function boot(handlers: Partial<Parameters<Game['bootGame']>[0]> = {}) {
  const client = game.bootGame({ onInit: () => {}, ...handlers });
  clients.push(client);
  return client;
}

const granted = () =>
  Object.entries(sdk.App.info().capabilities)
    .filter(([, state]) => state === 'granted')
    .map(([name]) => name)
    .sort();

describe('presets', () => {
  it('granted: a game that declares every capability, on the iPhone viewport', () => {
    const h = host({ preset: 'granted' });
    h.install();

    expect(granted()).toEqual([...CAPABILITIES].sort());
    expect(win.skkuverse).toMatchObject({ presentation: 'game' });
    expect(h.cssVar('--sv-inset-top')).toBe('91px');
    expect(h.cssVar('--sv-inset-bottom')).toBe('34px');
  });

  it('nothing-granted: the host is there and every domain reports itself unsupported', async () => {
    const h = host({ preset: 'nothing-granted' });
    h.install();
    await sdk.App.ready();

    expect(sdk.App.info()).toMatchObject({ inApp: true });
    expect(granted()).toEqual([]);
    expect(sdk.Haptic.isSupported()).toBe(false);
    expect(() => sdk.Haptic.impact('light')).toThrow(expect.objectContaining({ code: 'not_declared' }));
    expect(win.skkuverse).toMatchObject({ presentation: 'shell' });
    expect(h.methods()).toEqual(['app.ready']);
  });

  it('no-host: install does nothing, even after a long wait', () => {
    vi.useFakeTimers();
    const h = host({ preset: 'no-host' });
    h.install();
    vi.advanceTimersByTime(60_000);

    expect(h.installed).toBe(false);
    expect(win.skkuverse).toBeUndefined();
    expect(sdk.App.info().inApp).toBe(false);
  });

  it('late-host: a game page gives up first, then finds the host and reaches game.init', async () => {
    vi.useFakeTimers();
    const onNoHost = vi.fn();
    const onInit = vi.fn();
    const h = host({ preset: 'late-host' });
    boot({ onNoHost, onInit });
    h.install();
    expect(testing.HOST_PRESETS['late-host'].hostDelayMs).toBeGreaterThan(HOST_WAIT_MS);

    await vi.advanceTimersByTimeAsync(HOST_WAIT_MS + 1_000);
    expect(onNoHost).toHaveBeenCalledTimes(1);
    expect(h.installed).toBe(false);
    expect(onInit).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(testing.HOST_PRESETS['late-host'].hostDelayMs);
    expect(h.installed).toBe(true);
    expect(onInit).toHaveBeenCalledTimes(1);
    expect(h.methods()).toEqual(['app.ready', 'game.ready']);
    expect(onNoHost).toHaveBeenCalledTimes(1);
  });

  it('slow-init: the host is there at once and game.init comes late', async () => {
    vi.useFakeTimers();
    const onInit = vi.fn();
    const h = host({ preset: 'slow-init' });
    h.install();
    boot({ onInit });
    const late = testing.HOST_PRESETS['slow-init'].initDelayMs;

    await vi.advanceTimersByTimeAsync(late - 1);
    expect(h.methods()).toEqual(['app.ready', 'game.ready']);
    expect(onInit).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(onInit).toHaveBeenCalledTimes(1);
  });

  it('a host whose page does not declare share: Share posts nothing and says why', async () => {
    const h = host({ presentation: 'shell', capabilities: ['haptic'] });
    h.install();
    await sdk.App.ready();

    expect(sdk.Share.isSupported()).toBe(false);
    expect(() => sdk.Share.open({ url: 'https://skkuverse.com/p/m/x' })).toThrow(expect.objectContaining({ code: 'not_declared' }));
    expect(h.methods()).toEqual(['app.ready']);
    expect(granted()).toEqual(['haptic']);
  });

  it('a field passed beside the preset wins over the preset', () => {
    const h = host({ preset: 'granted', capabilities: ['backend'] });
    h.install();

    expect(granted()).toEqual(['backend']);
    expect(h.cssVar('--sv-inset-top')).toBe('91px');
  });

  it('throws for a name no preset has, naming the known ones', () => {
    expect(() => testing.createFakeHost({ preset: 'no-such-preset' as never })).toThrow(/unknown host preset "no-such-preset".*granted/);
    expect(() => testing.createFakeHost({ preset: 'toString' as never })).toThrow(/unknown host preset/);
  });

  it('without a preset the host is the one the game contract has always seen: a game that declares nothing', () => {
    const h = host();
    h.install();

    expect(granted()).toEqual([]);
    expect(win.skkuverse).toMatchObject({ presentation: 'game' });
    expect(h.cssVar('--sv-inset-top')).toBe('0px');
  });
});

/** A `backend.call` once the page has said `app.ready`: the SDK refuses any call before. */
const callBackend = async (options?: Parameters<Transport['request']>[2]) => {
  await sdk.App.ready();
  return transport.request('backend.call', { fn: 'echo' }, options);
};

describe('failure modes', () => {
  const echo = callBackend;

  it('an error code: rejects at once with that code', async () => {
    const h = host({ preset: 'granted', failureModes: { 'backend.call': 'rate_limited' } });
    h.install();

    await expect(echo()).rejects.toMatchObject({ name: 'MiniappError', code: 'rate_limited' });
    expect(h.log.at(-1)).toMatchObject({ from: 'host', event: 'response', data: { ok: false, error: { code: 'rate_limited' } } });
  });

  it('timeout: nothing answers, so the request times out by its own clock', async () => {
    vi.useFakeTimers();
    const h = host({ preset: 'granted', failureModes: { 'backend.call': 'timeout' } });
    h.install();
    const outcome = echo({ timeoutMs: 200 }).catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(199);
    expect(h.log.some((entry) => entry.from === 'host')).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await outcome).toMatchObject({ code: 'timeout' });
  });

  it('{slowMs}: answers after that long, and not before', async () => {
    vi.useFakeTimers();
    host({ preset: 'granted', failureModes: { 'backend.call': { slowMs: 300 } } }).install();
    const settled = vi.fn();
    const outcome = echo().then(settled);

    await vi.advanceTimersByTimeAsync(299);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await outcome;
    expect(settled).toHaveBeenCalledWith(null);
  });

  it('changes only the method it names', async () => {
    host({ preset: 'granted', failureModes: { 'backend.call': 'busy' } }).install();

    await expect(echo()).rejects.toMatchObject({ code: 'busy' });
    await expect(transport.request('ads.showRewarded', { placement: 'revive' })).resolves.toBeNull();
  });

  it('a named method joins the grants, where the host would have refused it as not_declared', async () => {
    host({ capabilities: [] }).install();
    await expect(echo()).rejects.toMatchObject({ code: 'not_declared' });

    vi.resetModules();
    win = new EventTarget() as Page;
    vi.stubGlobal('window', win);
    sdk = await import('../src');
    transport = await import('../src/transport');
    testing = await import('../src/testing');
    host({ capabilities: [], unsupported: ['backend'], failureModes: { 'backend.call': 'busy' } }).install();

    expect(granted()).toEqual(['backend']);
    await expect(echo()).rejects.toMatchObject({ code: 'busy' });
  });

  it('a granted request with no mode resolves null', async () => {
    host({ capabilities: ['backend'] }).install();

    await expect(echo()).resolves.toBeNull();
  });

  it('refuses to name a method that is not a request method', () => {
    expect(() => testing.createFakeHost({ failureModes: { 'demo.echo': 'busy' } })).toThrow(/demo\.echo is not a request method/);
    expect(() => testing.createFakeHost({ failureModes: { 'haptic.impact': 'busy' } })).toThrow(/haptic\.impact is not a request method/);
  });
});

describe('use and resetHandlers', () => {
  const echo = () => callBackend();

  it('use without once keeps answering until resetHandlers', async () => {
    const h = host({ preset: 'granted', failureModes: { 'backend.call': 'busy' } });
    h.install();
    h.use({ 'backend.call': 'internal' });

    await expect(echo()).rejects.toMatchObject({ code: 'internal' });
    await expect(echo()).rejects.toMatchObject({ code: 'internal' });
    h.resetHandlers();
    await expect(echo()).rejects.toMatchObject({ code: 'busy' });
  });

  it('use with once answers the next request only, then the base mode comes back', async () => {
    const h = host({ preset: 'granted', failureModes: { 'backend.call': 'busy' } });
    h.install();
    h.use({ 'backend.call': 'internal' }, { once: true });

    await expect(echo()).rejects.toMatchObject({ code: 'internal' });
    await expect(echo()).rejects.toMatchObject({ code: 'busy' });
  });

  it('use once on a method with no base mode lets the second request resolve', async () => {
    const h = host({ preset: 'granted' });
    h.use({ 'backend.call': 'internal' }, { once: true });
    h.install();

    await expect(echo()).rejects.toMatchObject({ code: 'internal' });
    await expect(echo()).resolves.toBeNull();
  });

  it('the newest override wins, and a spent once override falls back to the one under it', async () => {
    const h = host({ preset: 'granted' });
    h.use({ 'backend.call': 'busy' });
    h.use({ 'backend.call': 'internal' }, { once: true });
    h.install();

    await expect(echo()).rejects.toMatchObject({ code: 'internal' });
    await expect(echo()).rejects.toMatchObject({ code: 'busy' });
  });

  it('resetHandlers drops a once override that no request used', async () => {
    const h = host({ preset: 'granted', capabilities: ['backend'] });
    h.install();
    h.use({ 'backend.call': 'busy' }, { once: true });
    h.resetHandlers();

    await expect(echo()).resolves.toBeNull();
  });

  it('use before install grants the method, and after install it refuses one the host does not grant', () => {
    const before = host({ preset: 'nothing-granted' });
    before.use({ 'backend.call': 'busy' });
    before.install();
    expect(granted()).toEqual(['backend']);

    const after = host({ preset: 'nothing-granted' });
    after.install();
    expect(() => after.use({ 'backend.call': 'busy' })).toThrow(/backend\.call is not granted/);
    expect(() => after.use({ 'demo.nope': 'busy' })).toThrow(/demo\.nope is not a request method/);
  });
});

describe('dispose', () => {
  const echo = () => callBackend();

  it('cancels a delayed install and a delayed game.init', async () => {
    vi.useFakeTimers();
    const late = host({ preset: 'late-host' });
    late.install();
    late.dispose();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(late.installed).toBe(false);
    expect(win.skkuverse).toBeUndefined();
  });

  it('cancels a game.init that is still on its way', async () => {
    vi.useFakeTimers();
    const onInit = vi.fn();
    const h = host({ preset: 'slow-init' });
    h.install();
    boot({ onInit });
    await vi.advanceTimersByTimeAsync(0);
    expect(h.methods()).toEqual(['app.ready', 'game.ready']);

    h.dispose();
    await vi.advanceTimersByTimeAsync(5_000);

    expect(onInit).not.toHaveBeenCalled();
    expect(h.log.some((entry) => entry.from === 'host')).toBe(false);
  });

  it('cancels a slowMs answer that is still on its way', async () => {
    vi.useFakeTimers();
    const h = host({ capabilities: ['backend'], failureModes: { 'backend.call': { slowMs: 1_000 } } });
    h.install();
    void echo().catch(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(h.methods()).toEqual(['app.ready', 'backend.call']);

    h.dispose();
    await vi.advanceTimersByTimeAsync(5_000);

    expect(h.log.some((entry) => entry.from === 'host' && entry.event === 'response')).toBe(false);
  });

  it('cancels an answer that waits on a microtask', async () => {
    const h = host({ capabilities: ['backend'] });
    h.install();
    await sdk.App.ready();
    void transport.request('backend.call', { fn: 'echo' }).catch(() => {});
    expect(h.methods()).toEqual(['app.ready', 'backend.call']);

    h.dispose();
    await h.flush();

    expect(h.log.some((entry) => entry.from === 'host' && entry.event === 'response')).toBe(false);
  });
});

describe('delay validation', () => {
  const bad = [Number.NaN, -1, 2 ** 31, -Infinity];

  it.each(bad)('rejects %s for every delay, naming the field', (value) => {
    expect(() => testing.createFakeHost({ hostDelayMs: value })).toThrow(/hostDelayMs/);
    expect(() => testing.createFakeHost({ initDelayMs: value })).toThrow(/initDelayMs/);
    expect(() => testing.createFakeHost({ failureModes: { 'backend.call': { slowMs: value } } })).toThrow(/slowMs/);
    const h = host({ capabilities: ['backend'] });
    expect(() => h.use({ 'backend.call': { slowMs: value } })).toThrow(/slowMs/);
  });

  it('throws a RangeError, and 2147483647 is still allowed', () => {
    expect(() => testing.createFakeHost({ initDelayMs: -Infinity })).toThrow(RangeError);
    expect(() => testing.createFakeHost({ initDelayMs: 2 ** 31 - 1, hostDelayMs: 2 ** 31 - 1 })).not.toThrow();
  });

  it('use() throws before it records anything', async () => {
    const h = host({ capabilities: ['backend'] });
    expect(() => h.use({ 'backend.call': { slowMs: Number.NaN } })).toThrow(RangeError);
    h.install();

    await expect(callBackend()).resolves.toBeNull();
  });

  it('Infinity means never, for hostDelayMs, initDelayMs and slowMs', async () => {
    vi.useFakeTimers();
    const onInit = vi.fn();
    const never = host({ capabilities: ['backend'], hostDelayMs: Infinity });
    never.install();
    await vi.advanceTimersByTimeAsync(2 ** 31);
    expect(never.installed).toBe(false);

    const noInit = host({ capabilities: ['backend'], initDelayMs: Infinity });
    noInit.install();
    boot({ onInit });
    await vi.advanceTimersByTimeAsync(2 ** 31);
    expect(noInit.log.some((entry) => entry.from === 'host')).toBe(false);
    expect(onInit).not.toHaveBeenCalled();
  });

  it('slowMs Infinity never answers', async () => {
    vi.useFakeTimers();
    const h = host({ capabilities: ['backend'], failureModes: { 'backend.call': { slowMs: Infinity } } });
    h.install();
    const settled = vi.fn();
    void callBackend({ timeoutMs: 10_000 }).then(settled, settled);
    await vi.advanceTimersByTimeAsync(9_999);

    expect(h.log.some((entry) => entry.from === 'host')).toBe(false);
    expect(settled).not.toHaveBeenCalled();
  });
});

describe('preset data', () => {
  it('nothing-granted stands on the iPhone viewport', () => {
    expect(testing.resolvePreset('nothing-granted').viewport).toEqual(testing.IPHONE_VIEWPORT);
  });
});
