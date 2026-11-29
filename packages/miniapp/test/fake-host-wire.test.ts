import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Ads, App, Backend } from '../src';
import { hostBootstrapScript, hostDeliverScript, MESSAGE_EVENT, resolveCapabilities, type HostMessage, type Viewport } from '../src/protocol';
import { createFakeHost, IPHONE_VIEWPORT, type FakeHost } from '../src/testing';
import { installHostGlobal, type HostWindow } from '../src/testing/host-global';

// The fake host talks the app's wire. These cases hold it to the JSON the page posts and the JSON the page receives,
// and hold the host object it defines to the one the app's own script defines.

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

const ECHO = { id: 'demo', capabilities: ['backend', 'ads.rewarded'], backend: { kind: 'firebase', functions: ['echo'] } } as const;

function app(options: Parameters<typeof createFakeHost>[0] = {}) {
  const host = createFakeHost(options);
  hosts.push(host);
  host.install();
  return host;
}

/** The raw JSON the host sent the page, in order. */
const sent = (host: FakeHost) => host.log.flatMap((entry) => (entry.from === 'host' ? [entry.raw] : []));
/** The raw JSON the page posted, in order. */
const posted = (host: FakeHost) => host.log.flatMap((entry) => (entry.from === 'page' ? [entry.raw] : []));

describe('the envelope on the wire', () => {
  it('a request: the page posts one JSON string, the host acks it, then answers with a JSON response', async () => {
    const host = app({ manifest: ECHO, handlers: { 'backend.call': ({ data }) => data } });
    await App.ready();
    const heard: unknown[] = [];
    win.addEventListener(MESSAGE_EVENT, (event) => heard.push((event as CustomEvent).detail));

    await expect(Backend.call('echo', { a: 1 })).resolves.toEqual({ a: 1 });

    const [ready, call] = posted(host);
    expect(ready).toBe('{"method":"app.ready","params":{}}');
    const id = (JSON.parse(call!) as { id: string }).id;
    expect(call).toBe(`{"id":"${id}","method":"backend.call","params":{"fn":"echo","data":{"a":1}}}`);
    expect(sent(host)).toEqual([`{"ack":{"id":"${id}"}}`, `{"id":"${id}","ok":true,"result":{"a":1}}`]);
    expect(heard).toEqual([{ ack: { id } }, { id, ok: true, result: { a: 1 } }]);
  });

  it('a refusal: one JSON response with the error and no ack', async () => {
    const host = app({ manifest: { ...ECHO, backend: { kind: 'firebase', functions: ['echo'] } }, failures: { 'backend.call': 'busy' } });
    await App.ready();

    await expect(Backend.call('echo')).rejects.toMatchObject({ code: 'busy' });

    const id = (JSON.parse(posted(host)[1]!) as { id: string }).id;
    expect(sent(host)).toEqual([`{"id":"${id}","ok":false,"error":{"code":"busy","message":"backend.call was answered busy by the fake host"}}`]);
  });

  it('a cancel: the page posts { cancel: { id } } and the host stays silent for the request', async () => {
    const host = app({ manifest: ECHO, failures: { 'backend.call': 'dropped' } });
    await App.ready();
    const controller = new AbortController();

    const call = Backend.call('echo', {}, { signal: controller.signal });
    controller.abort();
    await expect(call).rejects.toMatchObject({ code: 'cancelled' });

    const id = (JSON.parse(posted(host)[1]!) as { id: string }).id;
    expect(posted(host)[2]).toBe(`{"cancel":{"id":"${id}"}}`);
    expect(sent(host)).toEqual([]);
  });

  it('a failed callable: the error JSON carries the backend code in data', async () => {
    const { CallableError } = await import('../src/testing');
    const host = app({
      manifest: ECHO,
      handlers: {
        'backend.call': () => {
          throw new CallableError('permission-denied', 'not yours');
        },
      },
    });
    await App.ready();

    await expect(Backend.call('echo')).rejects.toMatchObject({ code: 'backend', message: 'not yours', data: { code: 'permission-denied' } });

    const id = (JSON.parse(posted(host)[1]!) as { id: string }).id;
    expect(sent(host).at(-1)).toBe(`{"id":"${id}","ok":false,"error":{"code":"backend","message":"not yours","data":{"code":"permission-denied"}}}`);
  });

  it('an ad: availability, the grant and its events cross as the JSON the app sends', async () => {
    const host = app({
      manifest: ECHO,
      adsAvailable: { revive: true },
      handlers: { 'ads.showRewarded': () => ({ granted: true, rewardId: 'test-1' }) },
    });
    await App.ready();
    expect(sent(host)).toEqual(['{"event":"ads.availability","data":{"placement":"revive","available":true}}']);

    await expect(Ads.showRewarded({ placement: 'revive' })).resolves.toEqual({ granted: true, rewardId: 'test-1' });

    const id = (JSON.parse(posted(host)[1]!) as { id: string }).id;
    expect(sent(host).slice(1)).toEqual([
      `{"ack":{"id":"${id}"}}`,
      '{"event":"ads.availability","data":{"placement":"revive","available":false}}',
      `{"id":"${id}","ok":true,"result":{"granted":true,"rewardId":"test-1"}}`,
      '{"event":"ads.availability","data":{"placement":"revive","available":true}}',
    ]);
  });

  it('an event reaches the page as the same JSON string hostDeliverScript hands the app\'s host', async () => {
    const host = app();
    await App.ready();
    const message: HostMessage = { event: 'app.visibility', data: { visible: false } };

    host.send(message.event, message.data as never);

    const origin = 'https://demo.game.skkuverse.com';
    const received: string[] = [];
    const appsHost = { skkuverse: { receive: (json: string) => received.push(json) } };
    new Function('window', 'location', hostDeliverScript(origin, message))(appsHost, { origin });
    expect(received).toEqual([JSON.stringify(message)]);
    expect(sent(host)).toEqual(received);
  });
});

/** A scope for one host global: a window, a document that records `<html>`, and a location. */
function scope(origin = 'https://demo.game.skkuverse.com') {
  const css = new Map<string, string>();
  const attributes = new Map<string, string>();
  const window = new EventTarget() as Page;
  const document = {
    documentElement: {
      style: { setProperty: (name: string, value: string) => void css.set(name, value), getPropertyValue: (name: string) => css.get(name) ?? '' },
      setAttribute: (name: string, value: string) => attributes.set(name, value),
    },
  };
  const heard: unknown[] = [];
  window.addEventListener(MESSAGE_EVENT, (event) => heard.push((event as CustomEvent).detail));
  return { window, document, location: { origin }, css, attributes, heard };
}

const VIEWPORT: Viewport = IPHONE_VIEWPORT;
const MOVED: Viewport = { ...VIEWPORT, contentSafeArea: { ...VIEWPORT.contentSafeArea, top: 0 }, chrome: 'opaque' };

/** What the app's script leaves behind in a scope, and what the direct call leaves in another. */
function bothWays(options: { presentation: 'shell' | 'game'; capabilities: ReturnType<typeof resolveCapabilities>; viewport: Viewport }) {
  const script = scope();
  new Function('window', 'document', 'location', hostBootstrapScript(options))(script.window, script.document, script.location);
  const direct = scope();
  installHostGlobal(direct.window as unknown as HostWindow, direct.document, options);
  return { script, direct };
}

describe('the host global the fake host defines', () => {
  const OPTIONS = {
    presentation: 'game' as const,
    capabilities: resolveCapabilities(['haptic', 'share'], ['haptic']),
    viewport: VIEWPORT,
  };

  it('is what the app\'s hostBootstrapScript defines: the same object, the same CSS variables and the same attribute', () => {
    const { script, direct } = bothWays(OPTIONS);
    const [a, b] = [script, direct].map((s) => s.window.skkuverse as Record<string, unknown> & { getViewport(): Viewport });

    expect(Object.keys(b!).sort()).toEqual(Object.keys(a!).sort());
    expect({ ...b, getViewport: undefined, receive: undefined }).toEqual({ ...a, getViewport: undefined, receive: undefined });
    expect(b!.getViewport()).toEqual(a!.getViewport());
    expect(b!.getViewport()).toEqual(VIEWPORT);
    expect(Object.isFrozen(b)).toBe(Object.isFrozen(a));
    expect(Object.isFrozen(b!.capabilities)).toBe(Object.isFrozen(a!.capabilities));
    expect(direct.css).toEqual(script.css);
    expect(direct.css.get('--sv-inset-top')).toBe('91px');
    expect(direct.attributes).toEqual(script.attributes);
  });

  it('hands out a copy of the viewport, so a page cannot change what the host holds', () => {
    const { script, direct } = bothWays(OPTIONS);
    for (const s of [script, direct]) {
      const host = s.window.skkuverse as { getViewport(): Viewport };
      host.getViewport().safeArea.top = 999;
      expect(host.getViewport().safeArea.top).toBe(47);
    }
  });

  it('cannot be replaced, and a second install changes nothing', () => {
    const { script, direct } = bothWays(OPTIONS);
    for (const s of [script, direct]) {
      const before = s.window.skkuverse;
      expect(() => {
        s.window.skkuverse = {};
      }).toThrow(TypeError);
      expect(Object.getOwnPropertyDescriptor(s.window, 'skkuverse')).toMatchObject({ writable: false, configurable: false });
      expect(s.window.skkuverse).toBe(before);
    }
    installHostGlobal(direct.window as unknown as HostWindow, direct.document, { ...OPTIONS, presentation: 'shell' });
    expect(direct.window.skkuverse).toMatchObject({ presentation: 'game' });
  });

  it('receives JSON the way the script does: it dispatches each message that is an object, moves the viewport, and drops the rest', () => {
    const { script, direct } = bothWays(OPTIONS);
    const inputs = [
      JSON.stringify({ event: 'app.back', data: {} }),
      JSON.stringify({ ack: { id: 'r1' } }),
      JSON.stringify({ id: 'r1', ok: true, result: { a: 1 } }),
      JSON.stringify({ event: 'viewport.changed', data: MOVED }),
      JSON.stringify({ event: 'viewport.changed' }),
      'not json',
      '42',
      'null',
      '"text"',
    ];
    for (const s of [script, direct]) for (const input of inputs) (s.window.skkuverse as { receive(json: string): void }).receive(input);

    expect(direct.heard).toEqual(script.heard);
    expect(direct.heard).toHaveLength(5);
    expect(direct.css).toEqual(script.css);
    expect(direct.css.get('--sv-inset-top')).toBe('47px');
    expect(direct.attributes.get('data-sv-chrome')).toBe('opaque');
    expect((direct.window.skkuverse as { getViewport(): Viewport }).getViewport()).toEqual(MOVED);
    expect((script.window.skkuverse as { getViewport(): Viewport }).getViewport()).toEqual(MOVED);
  });
});

describe('a host that runs without eval', () => {
  it('installs, hosts a page and answers a request while Function and eval are refused', async () => {
    const eval_ = globalThis.eval;
    const Original = globalThis.Function;
    const refuse = () => {
      throw new EvalError('code generation from strings is not allowed');
    };
    vi.stubGlobal('eval', refuse);
    vi.stubGlobal('Function', new Proxy(Original, { construct: refuse, apply: refuse }));
    try {
      const host = app({ manifest: ECHO, handlers: { 'backend.call': ({ data }) => data } });
      await App.ready();
      await expect(Backend.call('echo', { a: 1 })).resolves.toEqual({ a: 1 });
      expect(host.methods()).toEqual(['app.ready', 'backend.call']);
    } finally {
      vi.stubGlobal('eval', eval_);
      vi.stubGlobal('Function', Original);
    }
  });
});
