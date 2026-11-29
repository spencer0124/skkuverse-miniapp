import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, Backend, MiniappError } from '../src';
import { ACK_TIMEOUT_MS } from '../src/protocol';
import { CallableError, createFakeHost, type FakeHost, type FakeHostOptions } from '../src/testing';

// The page and the app meet through the fake host, which runs the app's real bootstrap and parses what the page posts.
// Each case gets a window of its own: the transport keeps its state per window.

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

/** A callable's stub: what it gets as `data`, and what it returns. */
type CallableStub = (data: unknown) => unknown;

/** The app hosting a page whose manifest lists each of `functions` as a callable, and the page past its handshake. */
async function inApp(functions: Record<string, CallableStub>, options: FakeHostOptions = {}) {
  const host = createFakeHost({
    manifest: { presentation: 'game', capabilities: ['backend'], backend: { kind: 'firebase', functions: Object.keys(functions) } },
    handlers: { 'backend.call': ({ fn, data }) => functions[fn]!(data) },
    ...options,
  });
  hosts.push(host);
  host.install();
  await App.ready();
  return host;
}

const caught = (promise: Promise<unknown>) => promise.then(
  () => {
    throw new Error('the call did not reject');
  },
  (error: unknown) => error,
);

const hostSaid = (host: FakeHost) => host.log.flatMap((entry) => (entry.from === 'host' ? [entry.event] : []));

describe('Backend.call', () => {
  it('resolves with what the callable returned, and hands the callable the data the page sent', async () => {
    const seen: unknown[] = [];
    await inApp({
      echo: (data) => {
        seen.push(data);
        return { echoed: data, at: 7 };
      },
    });

    await expect(Backend.call('echo', { score: 120, rewardIds: ['r-1'] })).resolves.toEqual({
      echoed: { score: 120, rewardIds: ['r-1'] },
      at: 7,
    });
    expect(seen).toEqual([{ score: 120, rewardIds: ['r-1'] }]);
  });

  it('resolves with a refusal the callable decides, as a value and not an error', async () => {
    await inApp({ submit: () => ({ accepted: false, reason: 'implausible_score' }) });

    await expect(Backend.call('submit', { score: 9_999_999 })).resolves.toEqual({ accepted: false, reason: 'implausible_score' });
  });

  it('waits for an async callable', async () => {
    await inApp({ slow: async () => 'done' });

    await expect(Backend.call('slow')).resolves.toBe('done');
  });

  it('sends the name alone when there is no data, and the name with its data otherwise', async () => {
    const host = await inApp({ ping: () => 'pong' });

    await Backend.call('ping');
    await Backend.call('ping', null);
    await Backend.call('ping', { n: 1 });

    expect(host.messages.filter((message) => message !== null && 'method' in message && message.method === 'backend.call').map((message) => (message as { params: unknown }).params)).toEqual([
      { fn: 'ping' },
      { fn: 'ping', data: null },
      { fn: 'ping', data: { n: 1 } },
    ]);
  });

  it('rejects not_declared for a name the manifest does not list, and the host acks nothing', async () => {
    const host = await inApp({ submit: () => 'ok' });

    const error = await caught(Backend.call('refund', { n: 1 }));

    expect(error).toBeInstanceOf(MiniappError);
    expect(error).toMatchObject({ code: 'not_declared' });
    expect(hostSaid(host)).toEqual(['response']);
  });

  it.each(['toString', 'constructor', 'hasOwnProperty', 'valueOf'])('rejects not_declared for %s, a name an object inherits and the manifest does not list', async (fn) => {
    await inApp({ submit: () => 'ok' });

    await expect(Backend.call(fn)).rejects.toMatchObject({ code: 'not_declared' });
  });

  it('rejects backend with the callable\'s own code when the callable throws', async () => {
    const host = await inApp({
      submit: () => {
        throw new CallableError('permission-denied', 'the player may not submit');
      },
    });

    const error = await caught(Backend.call('submit', { score: 1 }));

    expect(error).toBeInstanceOf(MiniappError);
    expect(error).toMatchObject({ code: 'backend', message: 'the player may not submit', data: { code: 'permission-denied' } });
    expect(hostSaid(host)).toEqual(['ack', 'response']);
  });

  it('rejects internal when the stub fails for a reason of its own, so a bug in a stub is not mistaken for a callable error', async () => {
    await inApp({
      submit: () => {
        throw new TypeError('x is not a function');
      },
    });

    await expect(Backend.call('submit')).rejects.toMatchObject({ code: 'internal', message: 'x is not a function' });
  });

  it('rejects internal when an async stub rejects, and backend when it rejects with a CallableError', async () => {
    await inApp({
      broken: async () => {
        throw new TypeError('x is not a function');
      },
      denied: () => Promise.reject(new CallableError('permission-denied')),
    });

    await expect(Backend.call('broken')).rejects.toMatchObject({ code: 'internal', message: 'x is not a function' });
    await expect(Backend.call('denied')).rejects.toMatchObject({ code: 'backend', data: { code: 'permission-denied' } });
  });

  it.each(['rate_limited', 'busy', 'internal'] as const)('rejects %s when the host fails the call itself, and never runs the callable', async (code) => {
    const submit = vi.fn(() => 'ok');
    await inApp({ submit }, { failures: { 'backend.call': code } });

    await expect(Backend.call('submit')).rejects.toMatchObject({ code });
    expect(submit).not.toHaveBeenCalled();
  });

  it('refuses a name that is no function name, before anything is sent', async () => {
    const host = await inApp({ submit: () => 'ok' });

    await expect(Backend.call('Not Valid')).rejects.toMatchObject({ code: 'invalid_params' });
    await expect(Backend.call('has_underscore')).rejects.toMatchObject({ code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('refuses data that cannot be serialized, before anything is sent', async () => {
    const host = await inApp({ submit: () => 'ok' });

    await expect(Backend.call('submit', { n: 1n })).rejects.toMatchObject({ code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('rejects not_declared for a page whose manifest has no backend capability, and sends nothing', async () => {
    const host = createFakeHost({ manifest: { presentation: 'game', capabilities: ['haptic'] } });
    hosts.push(host);
    host.install();
    await App.ready();

    expect(Backend.isSupported()).toBe(false);
    await expect(Backend.call('submit')).rejects.toMatchObject({ code: 'not_declared' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('rejects not_ready before the handshake, and is supported once it is done', async () => {
    const host = createFakeHost({ manifest: { presentation: 'game', capabilities: ['backend'], backend: { kind: 'firebase', functions: ['submit'] } } });
    hosts.push(host);
    host.install();
    await expect(Backend.call('submit')).rejects.toMatchObject({ code: 'not_ready' });
    expect(Backend.isSupported()).toBe(false);
    await App.ready();
    expect(Backend.isSupported()).toBe(true);
  });
});

describe('Backend.call, when the call cannot complete', () => {
  /** How a promise settled, read without awaiting it, so a test can ask "not yet" at a given time. */
  const watch = (promise: Promise<unknown>) => {
    const seen: { done: boolean; value?: unknown; error?: unknown } = { done: false };
    promise.then(
      (value) => Object.assign(seen, { done: true, value }),
      (error: unknown) => Object.assign(seen, { done: true, error }),
    );
    return seen;
  };

  it('rejects timeout when the host takes the call and never answers, then tells the host the page gave up', async () => {
    vi.useFakeTimers();
    const host = await inApp({ submit: () => 'ok' }, { failures: { 'backend.call': 'timeout' } });
    const seen = watch(Backend.call('submit', {}, { timeoutMs: 5_000 }));

    await vi.advanceTimersByTimeAsync(4_999);
    expect(seen.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(seen.error).toMatchObject({ code: 'timeout' });
    expect(host.methods()).toEqual(['app.ready', 'backend.call', 'cancel']);
  });

  it('rejects internal when the host never takes the call, and tells the host the page gave up', async () => {
    vi.useFakeTimers();
    const host = await inApp({ submit: () => 'ok' }, { failures: { 'backend.call': 'dropped' } });
    const seen = watch(Backend.call('submit'));

    await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS);

    expect(seen.error).toMatchObject({ code: 'internal' });
    expect(host.methods()).toEqual(['app.ready', 'backend.call', 'cancel']);
  });

  it('rejects cancelled when the signal aborts, tells the host, and never delivers what the callable returns afterwards', async () => {
    vi.useFakeTimers();
    const submit = vi.fn(() => 'late');
    const host = await inApp({ submit }, { failures: { 'backend.call': { slowMs: 1_000 } } });
    const controller = new AbortController();
    const seen = watch(Backend.call('submit', {}, { signal: controller.signal }));
    await vi.advanceTimersByTimeAsync(500);

    controller.abort();
    await vi.advanceTimersByTimeAsync(2_000);

    expect(seen.error).toMatchObject({ code: 'cancelled' });
    expect(host.methods().at(-1)).toBe('cancel');
    expect(hostSaid(host)).toEqual(['ack']);
  });

  it('rejects at once for a signal that is already aborted, and sends nothing', async () => {
    const host = await inApp({ submit: () => 'ok' });

    await expect(Backend.call('submit', {}, { signal: AbortSignal.abort() })).rejects.toMatchObject({ code: 'cancelled' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('refuses a timeoutMs that is not a whole number of milliseconds a timer keeps', async () => {
    const host = await inApp({ submit: () => 'ok' });

    await expect(Backend.call('submit', {}, { timeoutMs: 0 })).rejects.toMatchObject({ code: 'invalid_params' });
    await expect(Backend.call('submit', {}, { timeoutMs: 1.5 })).rejects.toMatchObject({ code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready']);
  });
});
