import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, MiniappError } from '../src';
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
  host = createFakeHost({ presentation: 'shell', capabilities: ['backend'], failureModes: { 'backend.call': 'timeout' } });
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
