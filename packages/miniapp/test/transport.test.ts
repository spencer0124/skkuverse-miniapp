import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, MiniappError } from '../src';
import { ACK_TIMEOUT_MS } from '../src/protocol';
import { createFakeHost, type FakeHost } from '../src/testing';
import { request } from '../src/transport';

// `backend.call` has no domain until its SDK wrapper lands, so these reach the transport's `request` directly.

type Page = EventTarget & Record<string, unknown>;
let win: Page;
let host: FakeHost;

beforeEach(async () => {
  vi.useFakeTimers();
  win = new EventTarget() as Page;
  vi.stubGlobal('window', win);
  host = createFakeHost({
    manifest: { presentation: 'shell', capabilities: ['backend'], backend: { kind: 'firebase', functions: ['echo'] } },
    failures: { 'backend.call': 'timeout' },
  });
  host.install();
  await App.ready();
});

afterEach(() => {
  host.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const textBytes = (text: string) => new TextEncoder().encode(text).length;
const bytes = (value: unknown) => textBytes(JSON.stringify(value));
const CAP = 16_384;
/** `{ fn, data }` weighing exactly `total` bytes of UTF-8. */
const weighing = (total: number, filler = 'x') => {
  const base = bytes({ fn: 'echo', data: '' });
  return { fn: 'echo', data: filler.repeat(Math.floor((total - base) / textBytes(filler))) };
};

describe('request, before anything is sent', () => {
  it('rejects an oversized request at once with invalid_params, posts nothing and leaves no timer', async () => {
    const outcome = request('backend.call', weighing(CAP + 1)).catch((caught: unknown) => caught);
    expect(await outcome).toMatchObject({ name: 'MiniappError', code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('counts the limit in UTF-8 bytes: 가 weighs three', async () => {
    const fits = weighing(CAP, '가');
    expect(bytes(fits)).toBeLessThanOrEqual(CAP);
    void request('backend.call', fits).catch(() => {});
    expect(host.methods()).toEqual(['app.ready', 'backend.call']);

    const over = { ...fits, data: `${fits.data}가` };
    expect(bytes(over)).toBeGreaterThan(CAP);
    expect(JSON.stringify(over).length).toBeLessThan(CAP);
    await expect(request('backend.call', over)).rejects.toMatchObject({ code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready', 'backend.call']);
  });

  it('sends a request of exactly the limit', () => {
    const exact = weighing(CAP);
    expect(bytes(exact)).toBe(CAP);
    void request('backend.call', exact).catch(() => {});
    expect(host.methods()).toEqual(['app.ready', 'backend.call']);
  });

  it('rejects params that cannot be serialized with invalid_params, leaving nothing pending', async () => {
    const loop: Record<string, unknown> = { fn: 'echo' };
    loop.data = loop;
    await expect(request('backend.call', { fn: 'echo', data: 1n })).rejects.toMatchObject({ code: 'invalid_params' });
    await expect(request('backend.call', loop as never)).rejects.toMatchObject({ code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects params the method refuses with invalid_params', async () => {
    await expect(request('backend.call', { fn: 'Not Valid' })).rejects.toMatchObject({ code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('sends the params the guard rebuilt, never the page\'s object', () => {
    void request('backend.call', { fn: 'echo', data: { n: 1 }, stray: 1 } as never).catch(() => {});
    const sent = host.messages.at(-1);
    expect(sent).toMatchObject({ method: 'backend.call', params: { fn: 'echo', data: { n: 1 } } });
    expect(sent && 'params' in sent && sent.params).not.toHaveProperty('stray');
  });

  it.each([0, -1, 1.5, Number.NaN, Infinity, -Infinity, 2 ** 31, 2 ** 40])('rejects a timeoutMs of %s with invalid_params, and leaves no timer', async (timeoutMs) => {
    await expect(request('backend.call', { fn: 'echo' }, { timeoutMs })).rejects.toMatchObject({ code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([1, 50, 2 ** 31 - 1])('accepts a timeoutMs of %s', (timeoutMs) => {
    void request('backend.call', { fn: 'echo' }, { timeoutMs }).catch(() => {});
    expect(host.methods()).toEqual(['app.ready', 'backend.call']);
    expect(vi.getTimerCount()).toBe(1);
  });
});

describe('request, when the host cannot take the message', () => {
  it('rejects with internal and leaves no pending timer when the post throws', async () => {
    win.ReactNativeWebView = {
      postMessage: () => {
        throw new Error('the web view is gone');
      },
    };
    const caught = await request('backend.call', { fn: 'echo' }).catch((error: unknown) => error);
    expect(caught).toBeInstanceOf(MiniappError);
    expect(caught).toMatchObject({ code: 'internal' });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('request, acknowledged by the host', () => {
  const WAIT = 3_000;
  const call = (options: Parameters<typeof request>[2] = {}) => request('backend.call', { fn: 'echo' }, { timeoutMs: WAIT, ...options });

  /** How a request settled, read without awaiting it, so a test can ask "not yet" at a given time. */
  const watch = (promise: Promise<unknown>) => {
    const seen: { done: boolean; value?: unknown; error?: unknown } = { done: false };
    promise.then(
      (value) => Object.assign(seen, { done: true, value }),
      (error: unknown) => Object.assign(seen, { done: true, error }),
    );
    return seen;
  };
  const sentId = () => {
    const sent = host.messages.filter((message) => message !== null && 'id' in message && message.id !== undefined).at(-1);
    return (sent as { id: string }).id;
  };
  /** What the app does through `receive`, at a moment the test picks. */
  const deliver = (message: object) => (win.skkuverse as { receive(json: string): void }).receive(JSON.stringify(message));
  const ack = () => deliver({ ack: { id: sentId() } });
  const hostSaid = () => host.log.flatMap((entry) => (entry.from === 'host' ? [entry.event] : []));

  beforeEach(() => {
    host.fail({ 'backend.call': 'dropped' });
  });

  it('rejects with internal when no ack comes in the ack window, long before the method times out', async () => {
    const seen = watch(call({ timeoutMs: undefined }));

    await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS - 1);
    expect(seen.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(seen.error).toMatchObject({ name: 'MiniappError', code: 'internal' });
    expect(ACK_TIMEOUT_MS).toBeLessThan(75_000);
    expect(hostSaid()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('resolves when an ack is followed by the response', async () => {
    host.fail({ 'backend.call': { slowMs: 500 } });
    const seen = watch(call());

    await vi.advanceTimersByTimeAsync(499);
    expect(hostSaid()).toEqual(['ack']);
    expect(seen.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(seen).toMatchObject({ done: true, value: null });
    expect(hostSaid()).toEqual(['ack', 'response']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects with timeout when an ack is followed by silence, counted from the ack and not from the send', async () => {
    const seen = watch(call());
    await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS - 500);
    ack();

    await vi.advanceTimersByTimeAsync(WAIT - 1);
    expect(seen.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(seen.error).toMatchObject({ code: 'timeout' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stays pending past the ack window once acked', async () => {
    const seen = watch(call({ timeoutMs: 10 * ACK_TIMEOUT_MS }));
    await vi.advanceTimersByTimeAsync(10);
    ack();

    await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS * 1.5);

    expect(seen.done).toBe(false);
  });

  it('resolves with a response that comes before any ack', async () => {
    const seen = watch(call());
    await vi.advanceTimersByTimeAsync(100);
    deliver({ id: sentId(), ok: true, result: { n: 7 } });
    await host.flush();

    expect(seen).toMatchObject({ done: true, value: { n: 7 } });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects with the code of an error response that comes before any ack', async () => {
    const seen = watch(call());
    deliver({ id: sentId(), ok: false, error: { code: 'backend', message: 'no', data: { code: 'not-found' } } });
    await host.flush();

    expect(seen.error).toMatchObject({ code: 'backend', data: { code: 'not-found' } });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('settles a request the host refuses at once, with no ack', async () => {
    host.fail({ 'backend.call': 'rate_limited' });
    const seen = watch(call());
    await vi.advanceTimersByTimeAsync(0);

    expect(seen.error).toMatchObject({ code: 'rate_limited' });
    expect(hostSaid()).toEqual(['response']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores an ack that comes after the response', async () => {
    const seen = watch(call());
    const id = sentId();
    deliver({ id, ok: true, result: 1 });

    ack();
    await host.flush();

    expect(seen).toMatchObject({ done: true, value: 1 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores an ack that comes after the ack window ended the request', async () => {
    const seen = watch(call());
    await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS);

    ack();

    expect(seen.error).toMatchObject({ code: 'internal' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores a second ack: the method timeout stays counted from the first', async () => {
    const seen = watch(call());
    await vi.advanceTimersByTimeAsync(1_000);
    ack();
    await vi.advanceTimersByTimeAsync(1_000);
    ack();

    await vi.advanceTimersByTimeAsync(WAIT - 1_000 - 1);
    expect(seen.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(seen.error).toMatchObject({ code: 'timeout' });
  });

  it.each([
    ['a number', 7],
    ['null', null],
    ['an id that is not a string', { id: 7 }],
    ['an id no request has', { id: 'r0-nobody' }],
  ])('ignores an ack that carries %s', async (_label, ackBody) => {
    const seen = watch(call());
    deliver({ ack: ackBody });

    await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS);

    expect(seen.error).toMatchObject({ code: 'internal' });
  });

  describe('giving up on its own', () => {
    it('posts a cancel for the request when the ack window ends without an ack, so the host drops it if it arrives late', async () => {
      const seen = watch(call());
      const id = sentId();
      await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS - 1);
      expect(host.methods()).toEqual(['app.ready', 'backend.call']);

      await vi.advanceTimersByTimeAsync(1);

      expect(seen.error).toMatchObject({ code: 'internal' });
      expect(host.methods()).toEqual(['app.ready', 'backend.call', 'cancel']);
      expect(host.messages.at(-1)).toEqual({ cancel: { id } });
      expect(vi.getTimerCount()).toBe(0);
    });

    it('posts a cancel when the method timeout ends after the ack, naming the same request', async () => {
      host.fail({ 'backend.call': 'timeout' });
      const seen = watch(call());
      const id = sentId();
      await vi.advanceTimersByTimeAsync(WAIT - 1);
      expect(host.methods()).toEqual(['app.ready', 'backend.call']);
      expect(hostSaid()).toEqual(['ack']);

      await vi.advanceTimersByTimeAsync(1);

      expect(seen.error).toMatchObject({ code: 'timeout' });
      expect(host.methods()).toEqual(['app.ready', 'backend.call', 'cancel']);
      expect(host.messages.at(-1)).toEqual({ cancel: { id } });
      expect(vi.getTimerCount()).toBe(0);
    });

    it('posts nothing for a request the host answered in time', async () => {
      host.fail({ 'backend.call': { slowMs: 500 } });
      const seen = watch(call());

      await vi.advanceTimersByTimeAsync(WAIT * 2);

      expect(seen).toMatchObject({ done: true, value: null });
      expect(host.methods()).toEqual(['app.ready', 'backend.call']);
    });

    it('posts nothing for a request that failed with the host\'s own error', async () => {
      host.fail({ 'backend.call': 'rate_limited' });
      const seen = watch(call());

      await vi.advanceTimersByTimeAsync(WAIT * 2);

      expect(seen.error).toMatchObject({ code: 'rate_limited' });
      expect(host.methods()).toEqual(['app.ready', 'backend.call']);
    });

    it('ignores the ack and the answer that come after it gave up', async () => {
      const seen = watch(call());
      const id = sentId();
      await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS);

      deliver({ ack: { id } });
      deliver({ id, ok: true, result: 1 });
      await vi.advanceTimersByTimeAsync(WAIT * 2);

      expect(seen.error).toMatchObject({ code: 'internal' });
      expect(host.methods().filter((method) => method === 'cancel')).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('still rejects with timeout when the host cannot take the cancel', async () => {
      host.fail({ 'backend.call': 'timeout' });
      const seen = watch(call());
      await vi.advanceTimersByTimeAsync(10);
      win.ReactNativeWebView = {
        postMessage: () => {
          throw new Error('the web view is gone');
        },
      };

      await vi.advanceTimersByTimeAsync(WAIT);

      expect(seen.error).toMatchObject({ code: 'timeout' });
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe('cancelled by its signal', () => {
    it('before the ack: rejects with cancelled, tells the host and leaves no timer', async () => {
      const controller = new AbortController();
      const seen = watch(call({ signal: controller.signal }));
      await vi.advanceTimersByTimeAsync(500);

      controller.abort();
      await host.flush();

      expect(seen.error).toMatchObject({ name: 'MiniappError', code: 'cancelled' });
      expect(host.methods()).toEqual(['app.ready', 'backend.call', 'cancel']);
      expect(host.messages.at(-1)).toEqual({ cancel: { id: sentId() } });
      expect(vi.getTimerCount()).toBe(0);
    });

    it('after the ack: rejects with cancelled, tells the host and leaves no timer', async () => {
      host.fail({ 'backend.call': 'timeout' });
      const controller = new AbortController();
      const seen = watch(call({ signal: controller.signal, timeoutMs: 10 * ACK_TIMEOUT_MS }));
      await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS * 2);
      expect(hostSaid()).toEqual(['ack']);
      expect(seen.done).toBe(false);

      controller.abort();
      await host.flush();

      expect(seen.error).toMatchObject({ code: 'cancelled' });
      expect(host.methods().at(-1)).toBe('cancel');
      expect(vi.getTimerCount()).toBe(0);
    });

    it('ignores what the host sends afterwards', async () => {
      const controller = new AbortController();
      const seen = watch(call({ signal: controller.signal }));
      const id = sentId();
      controller.abort();

      deliver({ ack: { id } });
      deliver({ id, ok: true, result: 1 });
      await vi.advanceTimersByTimeAsync(WAIT * 2);

      expect(seen.error).toMatchObject({ code: 'cancelled' });
      expect(vi.getTimerCount()).toBe(0);
    });

    it('still rejects with cancelled when the host cannot take the cancel', async () => {
      const controller = new AbortController();
      const seen = watch(call({ signal: controller.signal }));
      win.ReactNativeWebView = {
        postMessage: () => {
          throw new Error('the web view is gone');
        },
      };

      controller.abort();
      await host.flush();

      expect(seen.error).toMatchObject({ code: 'cancelled' });
      expect(vi.getTimerCount()).toBe(0);
    });

    it('with a signal already aborted: rejects at once and sends nothing', async () => {
      const seen = watch(call({ signal: AbortSignal.abort() }));
      await vi.advanceTimersByTimeAsync(0);

      expect(seen.error).toMatchObject({ code: 'cancelled' });
      expect(host.methods()).toEqual(['app.ready']);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('after the request settled: sends nothing', async () => {
      const controller = new AbortController();
      const seen = watch(call({ signal: controller.signal }));
      deliver({ id: sentId(), ok: true, result: 1 });

      controller.abort();
      await host.flush();

      expect(seen).toMatchObject({ done: true, value: 1 });
      expect(host.methods()).toEqual(['app.ready', 'backend.call']);
    });
  });
});
