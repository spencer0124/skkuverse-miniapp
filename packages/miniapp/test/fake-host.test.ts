import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST_WAIT_MS } from '../src/watch-host';
import { ACK_TIMEOUT_MS, CAPABILITIES } from '../src/protocol';

type Page = EventTarget & Record<string, unknown>;
type Sdk = typeof import('../src');
type Transport = typeof import('../src/transport');
type Testing = typeof import('../src/testing');

let win: Page;
let sdk: Sdk;
let transport: Transport;
let testing: Testing;
let hosts: ReturnType<Testing['createFakeHost']>[];

beforeEach(async () => {
  vi.resetModules();
  win = new EventTarget() as Page;
  vi.stubGlobal('window', win);
  sdk = await import('../src');
  transport = await import('../src/transport');
  testing = await import('../src/testing');
  hosts = [];
});

afterEach(() => {
  for (const host of hosts) host.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function host(options?: Parameters<Testing['createFakeHost']>[0]) {
  const created = testing.createFakeHost(options);
  hosts.push(created);
  return created;
}

const hostSaid = (h: ReturnType<Testing['createFakeHost']>) => h.log.flatMap((entry) => (entry.from === 'host' ? [entry.event] : []));

const granted = () =>
  Object.entries(sdk.App.info().capabilities)
    .filter(([, state]) => state === 'granted')
    .map(([name]) => name)
    .sort();

const FIREBASE = { capabilities: ['backend'], backend: { kind: 'firebase', functions: ['echo'] } } as const;

describe('the manifest', () => {
  it('without one, the host presents a game that declares nothing, on a zero viewport', () => {
    const h = host();
    h.install();

    expect(granted()).toEqual([]);
    expect(win.skkuverse).toMatchObject({ presentation: 'game', protocol: 3 });
    expect(h.cssVar('--sv-inset-top')).toBe('0px');
  });

  it('derives the injected map: granted when declared and supported, unsupported when the host lacks it, not_declared otherwise', () => {
    host({ manifest: { capabilities: ['haptic', 'share', 'map'] }, unsupported: ['share'] }).install();

    expect(sdk.App.info().capabilities).toMatchObject({ haptic: 'granted', share: 'unsupported', map: 'granted', link: 'not_declared', backend: 'not_declared' });
  });

  it('lets not_declared win over unsupported, so a page is not told what the host lacks for what it never asked', () => {
    host({ manifest: { capabilities: ['haptic'] }, unsupported: ['share', 'haptic'] }).install();

    expect(sdk.App.info().capabilities).toMatchObject({ haptic: 'unsupported', share: 'not_declared' });
  });

  it('takes a manifest parseManifest returned, id, shell and all', async () => {
    const { parseManifest } = await import('../src/manifest');
    const manifest = parseManifest({
      id: 'wave-run',
      presentation: 'shell',
      capabilities: ['haptic', 'backend'],
      backend: { kind: 'firebase', functions: ['submit'] },
      shell: { bar: 'top', header: 'opaque', statusBar: 'dark', background: '#ffffff' },
    });
    host({ manifest }).install();

    expect(win.skkuverse).toMatchObject({ presentation: 'shell' });
    expect(granted()).toEqual(['backend', 'haptic']);
  });

  it('presents the page as the manifest says, and the presentation grants nothing', () => {
    host({ manifest: { presentation: 'shell' } }).install();

    expect(win.skkuverse).toMatchObject({ presentation: 'shell' });
    expect(granted()).toEqual([]);
  });

  it('the host is there but the page declares nothing: every domain reports itself not declared', async () => {
    const h = host({ manifest: { presentation: 'shell', capabilities: [] }, viewport: testing.IPHONE_VIEWPORT });
    h.install();
    await sdk.App.ready();

    expect(sdk.App.info()).toMatchObject({ inApp: true });
    expect(sdk.Haptic.isSupported()).toBe(false);
    expect(() => sdk.Haptic.impact('light')).toThrow(expect.objectContaining({ code: 'not_declared' }));
    expect(h.methods()).toEqual(['app.ready']);
    expect(h.cssVar('--sv-inset-top')).toBe('91px');
    expect(h.cssVar('--sv-inset-bottom')).toBe('34px');
  });

  it.each([
    ['backend with no firebase kind', { capabilities: ['backend'] }, /"backend", which needs manifest\.backend\.kind "firebase"/],
    ['a firebase kind with no backend', { backend: { kind: 'firebase', functions: ['echo'] } }, /must include "backend"/],
    ['an id that is no id', { id: 'Wave Run' }, /manifest\.id "Wave Run" must match/],
    ['a function name a page cannot pass', { capabilities: ['backend'], backend: { kind: 'firebase', functions: ['bad/name'] } }, /names "bad\/name", which must match/],
    ['a callable name over the Cloud Functions limit', { id: 'a'.repeat(50), capabilities: ['backend'], backend: { kind: 'firebase', functions: ['submitScore'] } }, /makes the callable "mini_a+_submitScore", \d+ characters/],
  ] as const)('throws for %s, as the manifest parser refuses it', (_label, manifest, message) => {
    expect(() => testing.createFakeHost({ manifest })).toThrow(message);
  });
});

describe('the host that is not there on time', () => {
  it('hostDelayMs Infinity: install does nothing, even after a long wait, as in a plain browser', () => {
    vi.useFakeTimers();
    const h = host({ hostDelayMs: Infinity });
    h.install();
    vi.advanceTimersByTime(60_000);

    expect(h.installed).toBe(false);
    expect(win.skkuverse).toBeUndefined();
    expect(sdk.App.info().inApp).toBe(false);
  });

  it('a host later than App.ready() waits: the first call gives up, and a later call finds the host', async () => {
    vi.useFakeTimers();
    const h = host({ hostDelayMs: HOST_WAIT_MS + 5_000, manifest: { capabilities: ['haptic'] } });
    h.install();

    const first = sdk.App.ready().catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(HOST_WAIT_MS + 1_000);
    expect(await first).toMatchObject({ code: 'unsupported' });
    expect(h.installed).toBe(false);

    await vi.advanceTimersByTimeAsync(5_000);
    expect(h.installed).toBe(true);
    await sdk.App.ready();
    expect(h.methods()).toEqual(['app.ready']);
    expect(sdk.Haptic.isSupported()).toBe(true);
  });

  it('a host that comes in time hands the page its handshake without a reload', async () => {
    vi.useFakeTimers();
    const h = host({ hostDelayMs: 2_000 });
    h.install();
    const ready = sdk.App.ready();
    await vi.advanceTimersByTimeAsync(2_100);

    await expect(ready).resolves.toMatchObject({ inApp: true });
    expect(h.methods()).toEqual(['app.ready']);
  });
});

const callBackend = async (options?: Parameters<Transport['request']>[2]) => {
  await sdk.App.ready();
  return transport.request('backend.call', { fn: 'echo' }, options);
};

describe('failures', () => {
  const echo = callBackend;

  it('an error code: rejects at once with that code', async () => {
    const h = host({ manifest: FIREBASE, failures: { 'backend.call': 'rate_limited' } });
    h.install();

    await expect(echo()).rejects.toMatchObject({ name: 'MiniappError', code: 'rate_limited' });
    expect(h.log.at(-1)).toMatchObject({ from: 'host', event: 'response', data: { ok: false, error: { code: 'rate_limited' } } });
  });

  it('timeout: acks and then never answers, so the request times out by its own clock, counted from the ack', async () => {
    vi.useFakeTimers();
    const h = host({ manifest: FIREBASE, failures: { 'backend.call': 'timeout' } });
    h.install();
    const outcome = echo({ timeoutMs: 10 * ACK_TIMEOUT_MS }).catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(10 * ACK_TIMEOUT_MS - 1);
    expect(hostSaid(h)).toEqual(['ack']);
    await vi.advanceTimersByTimeAsync(1);
    expect(await outcome).toMatchObject({ code: 'timeout' });
    expect(hostSaid(h)).toEqual(['ack']);
  });

  it('dropped: takes nothing, so the request ends at the ack window and not at its own timeout', async () => {
    vi.useFakeTimers();
    const h = host({ manifest: FIREBASE, failures: { 'backend.call': 'dropped' } });
    h.install();
    const settled = vi.fn();
    const outcome = echo({ timeoutMs: 10 * ACK_TIMEOUT_MS }).catch((error: unknown) => settled(error));

    await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS - 1);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await outcome;

    expect(settled).toHaveBeenCalledWith(expect.objectContaining({ name: 'MiniappError', code: 'internal' }));
    expect(h.methods()).toEqual(['app.ready', 'backend.call', 'cancel']);
    expect(hostSaid(h)).toEqual([]);
  });

  it.each(['internal', 'backend'] as const)('%s: acks the request, then answers with the error', async (code) => {
    const h = host({ manifest: FIREBASE, failures: { 'backend.call': code } });
    h.install();

    await expect(echo()).rejects.toMatchObject({ code });
    expect(hostSaid(h)).toEqual(['ack', 'response']);
  });

  it.each(['unsupported', 'not_declared', 'invalid_params', 'busy', 'rate_limited'] as const)('%s: a refusal, answered with no ack', async (code) => {
    const h = host({ manifest: FIREBASE, failures: { 'backend.call': code } });
    h.install();

    await expect(echo()).rejects.toMatchObject({ code });
    expect(hostSaid(h)).toEqual(['response']);
  });

  it('{slowMs}: acks at once, answers after that long, and not before', async () => {
    vi.useFakeTimers();
    const h = host({ manifest: FIREBASE, failures: { 'backend.call': { slowMs: 300 } } });
    h.install();
    const settled = vi.fn();
    const outcome = echo().then(settled);

    await vi.advanceTimersByTimeAsync(299);
    expect(hostSaid(h)).toEqual(['ack']);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await outcome;
    expect(settled).toHaveBeenCalledWith(null);
    expect(hostSaid(h)).toEqual(['ack', 'response']);
  });

  it('changes only the method it names', async () => {
    host({ manifest: { capabilities: ['backend', 'ads.rewarded'], backend: FIREBASE.backend }, failures: { 'backend.call': 'busy' } }).install();

    await expect(echo()).rejects.toMatchObject({ code: 'busy' });
    await expect(transport.request('ads.showRewarded', { placement: 'revive' })).resolves.toEqual({ granted: false, reason: 'unavailable' });
  });

  it('a failure never grants: a page that declares nothing meets not_declared, whatever the failure names', async () => {
    host({ manifest: { capabilities: [] }, failures: { 'backend.call': 'busy' } }).install();

    expect(granted()).toEqual([]);
    await expect(echo()).rejects.toMatchObject({ code: 'not_declared' });
  });

  it('a granted request with no handler resolves null', async () => {
    host({ manifest: FIREBASE }).install();

    await expect(echo()).resolves.toBeNull();
  });

  it('refuses to name a method that is not a request method', () => {
    expect(() => testing.createFakeHost({ failures: { 'demo.echo': 'busy' } as never })).toThrow(/demo\.echo is not a request method/);
    expect(() => testing.createFakeHost({ failures: { 'haptic.impact': 'busy' } as never })).toThrow(/haptic\.impact is not a request method/);
  });
});

describe('fail and resetFailures', () => {
  const echo = () => callBackend();

  it('fail without once keeps answering until resetFailures', async () => {
    const h = host({ manifest: FIREBASE, failures: { 'backend.call': 'busy' } });
    h.install();
    h.fail({ 'backend.call': 'internal' });

    await expect(echo()).rejects.toMatchObject({ code: 'internal' });
    await expect(echo()).rejects.toMatchObject({ code: 'internal' });
    h.resetFailures();
    await expect(echo()).rejects.toMatchObject({ code: 'busy' });
  });

  it('fail with once answers the next request only, then the base failure comes back', async () => {
    const h = host({ manifest: FIREBASE, failures: { 'backend.call': 'busy' } });
    h.install();
    h.fail({ 'backend.call': 'internal' }, { once: true });

    await expect(echo()).rejects.toMatchObject({ code: 'internal' });
    await expect(echo()).rejects.toMatchObject({ code: 'busy' });
  });

  it('fail once on a method with no base failure lets the second request resolve', async () => {
    const h = host({ manifest: FIREBASE });
    h.fail({ 'backend.call': 'internal' }, { once: true });
    h.install();

    await expect(echo()).rejects.toMatchObject({ code: 'internal' });
    await expect(echo()).resolves.toBeNull();
  });

  it('the newest override wins, and a spent once override falls back to the one under it', async () => {
    const h = host({ manifest: FIREBASE });
    h.fail({ 'backend.call': 'busy' });
    h.fail({ 'backend.call': 'internal' }, { once: true });
    h.install();

    await expect(echo()).rejects.toMatchObject({ code: 'internal' });
    await expect(echo()).rejects.toMatchObject({ code: 'busy' });
  });

  it('resetFailures drops a once override that no request used', async () => {
    const h = host({ manifest: FIREBASE });
    h.install();
    h.fail({ 'backend.call': 'busy' }, { once: true });
    h.resetFailures();

    await expect(echo()).resolves.toBeNull();
  });

  it('fail refuses a method that is not a request method, and a delay that setTimeout cannot keep, before it records anything', async () => {
    const h = host({ manifest: FIREBASE });
    expect(() => h.fail({ 'demo.nope': 'busy' } as never)).toThrow(/demo\.nope is not a request method/);
    expect(() => h.fail({ 'backend.call': { slowMs: Number.NaN } })).toThrow(RangeError);
    h.install();

    await expect(callBackend()).resolves.toBeNull();
  });
});

describe('dispose', () => {
  const echo = () => callBackend();

  it('cancels a delayed install', async () => {
    vi.useFakeTimers();
    const late = host({ hostDelayMs: 15_000 });
    late.install();
    late.dispose();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(late.installed).toBe(false);
    expect(win.skkuverse).toBeUndefined();
  });

  it('cancels a slowMs answer that is still on its way', async () => {
    vi.useFakeTimers();
    const h = host({ manifest: FIREBASE, failures: { 'backend.call': { slowMs: 1_000 } } });
    h.install();
    void echo().catch(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(h.methods()).toEqual(['app.ready', 'backend.call']);

    h.dispose();
    await vi.advanceTimersByTimeAsync(5_000);

    expect(h.log.some((entry) => entry.from === 'host' && entry.event === 'response')).toBe(false);
  });

  it('cancels an answer that waits on a microtask', async () => {
    const h = host({ manifest: FIREBASE });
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
    expect(() => testing.createFakeHost({ failures: { 'backend.call': { slowMs: value } } })).toThrow(/slowMs/);
    const h = host({ manifest: FIREBASE });
    expect(() => h.fail({ 'backend.call': { slowMs: value } })).toThrow(/slowMs/);
  });

  it('throws a RangeError, and 2147483647 is still allowed', () => {
    expect(() => testing.createFakeHost({ hostDelayMs: -Infinity })).toThrow(RangeError);
    expect(() => testing.createFakeHost({ hostDelayMs: 2 ** 31 - 1 })).not.toThrow();
  });

  it('Infinity means never, for hostDelayMs', async () => {
    vi.useFakeTimers();
    const never = host({ manifest: FIREBASE, hostDelayMs: Infinity });
    never.install();
    await vi.advanceTimersByTimeAsync(2 ** 31);
    expect(never.installed).toBe(false);
  });

  it('slowMs Infinity never answers', async () => {
    vi.useFakeTimers();
    const h = host({ manifest: FIREBASE, failures: { 'backend.call': { slowMs: Infinity } } });
    h.install();
    const settled = vi.fn();
    void callBackend({ timeoutMs: 10_000 }).then(settled, settled);
    await vi.advanceTimersByTimeAsync(9_999);

    expect(hostSaid(h)).toEqual(['ack']);
    expect(settled).not.toHaveBeenCalled();
  });
});

describe('handlers', () => {
  const ECHO = { id: 'wave-run', capabilities: ['backend', 'ads.rewarded'], backend: { kind: 'firebase', functions: ['echo'] } } as const;

  it('route each request method to its own handler, with the method\'s params and the page\'s id', async () => {
    const backend = vi.fn(({ fn, data }: { fn: string; data?: unknown }) => ({ fn, data }));
    const showRewarded = vi.fn(() => ({ granted: false, reason: 'dismissed' }) as const);
    host({ manifest: ECHO, handlers: { 'backend.call': backend, 'ads.showRewarded': showRewarded } }).install();
    await sdk.App.ready();

    await expect(sdk.Backend.call('echo', { a: 1 })).resolves.toEqual({ fn: 'echo', data: { a: 1 } });
    await expect(sdk.Ads.showRewarded({ placement: 'revive' })).resolves.toEqual({ granted: false, reason: 'dismissed' });

    expect(backend).toHaveBeenCalledExactlyOnceWith({ fn: 'echo', data: { a: 1 } }, { id: 'wave-run' });
    expect(showRewarded).toHaveBeenCalledExactlyOnceWith({ placement: 'revive' }, { id: 'wave-run' });
  });

  it('give a manifest with no id the default one', async () => {
    const backend = vi.fn(() => null);
    host({ manifest: FIREBASE, handlers: { 'backend.call': backend } }).install();
    await sdk.App.ready();
    await sdk.Backend.call('echo');

    expect(backend).toHaveBeenCalledExactlyOnceWith({ fn: 'echo' }, { id: 'fake-host' });
  });

  it('may be async, and the page waits for the result', async () => {
    host({ manifest: FIREBASE, handlers: { 'backend.call': async ({ data }) => data } }).install();
    await sdk.App.ready();

    await expect(sdk.Backend.call('echo', [1, 2])).resolves.toEqual([1, 2]);
  });

  it('refuse a method that is not a request method, so a handler for a notification cannot sit unused', () => {
    expect(() => testing.createFakeHost({ handlers: { 'haptic.impact': () => null } as never })).toThrow(/haptic\.impact is not a request method, so handlers cannot name it/);
    expect(() => testing.createFakeHost({ handlers: { 'demo.echo': () => null } as never })).toThrow(/demo\.echo is not a request method/);
  });

  it('are typed by the method: its params in, its result out', () => {
    const never = () => {
      testing.createFakeHost({
        handlers: {
          'ads.showRewarded': ({ placement }) => ({ granted: true, rewardId: placement }),
          'backend.call': ({ fn, data }) => ({ fn, data }),
        },
      });
      // @ts-expect-error
      testing.createFakeHost({ handlers: { 'ads.showRewarded': () => ({ granted: false, reason: 'because' }) } });
      // @ts-expect-error
      testing.createFakeHost({ handlers: { 'ads.showRewarded': ({ fn }) => ({ granted: false, reason: fn }) } });
      // @ts-expect-error
      testing.createFakeHost({ handlers: { 'haptic.impact': () => null } });
      // @ts-expect-error
      testing.createFakeHost({ failures: { 'haptic.impact': 'busy' } });
      // @ts-expect-error
      testing.createFakeHost({ failures: { 'backend.call': 'broken' } });
    };
    expect(never).toBeTypeOf('function');
  });
});

describe('onLog', () => {
  it('hands over each entry as it is logged, in both directions, and a held event when the host delivers it', async () => {
    const h = host({ manifest: { capabilities: ['haptic'] } });
    h.install();
    const seen: unknown[] = [];
    const off = h.onLog((entry) => seen.push(entry));
    h.visibility(false);
    expect(seen).toEqual([]);

    await sdk.App.ready();
    sdk.Haptic.impact('light');
    await h.flush();

    expect(seen).toEqual(h.log);
    expect(seen.map((entry) => (entry as { from: string }).from)).toEqual(['page', 'host', 'page']);

    off();
    h.visibility(true);
    await h.flush();
    expect(seen).toHaveLength(3);
  });

  it('delivers every event and calls every other listener when one throws, and rethrows its error from a microtask', async () => {
    const reported: unknown[] = [];
    const queue = globalThis.queueMicrotask;
    vi.stubGlobal('queueMicrotask', (fn: () => void) =>
      queue(() => {
        try {
          fn();
        } catch (error) {
          reported.push(error);
        }
      }),
    );
    const h = host({ manifest: { capabilities: ['haptic'] } });
    h.install();
    const visible = vi.fn();
    sdk.App.subscribe('app.visibility', visible);
    const boom = new Error('boom');
    h.onLog(() => {
      throw boom;
    });
    const logged: unknown[] = [];
    h.onLog((entry) => logged.push(entry));

    h.visibility(false);
    h.visibility(true);
    await sdk.App.ready();
    h.visibility(false);
    await h.flush();

    expect(visible.mock.calls).toEqual([[{ visible: false }], [{ visible: true }], [{ visible: false }]]);
    expect(logged).toEqual(h.log);
    expect(reported).toEqual(h.log.map(() => boom));
  });
});
