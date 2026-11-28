import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, Leaderboard, MiniappError } from '../src';
import { createFakeHost, type FakeHost, type FakeHostOptions } from '../src/testing';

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
  vi.unstubAllGlobals();
});

async function inApp(options: FakeHostOptions = {}, { readied = true }: { readied?: boolean } = {}) {
  const host = createFakeHost({ ...options, manifest: { presentation: 'game', capabilities: ['leaderboard'], ...options.manifest } });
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

describe('Leaderboard.open', () => {
  it('posts one leaderboard.open with no params, and nothing else', async () => {
    const host = await inApp();

    Leaderboard.open();

    expect(host.messages.slice(1)).toEqual([{ method: 'leaderboard.open', params: {} }]);
  });

  it('is gated by the leaderboard capability: not_declared when the manifest does not declare it, and nothing is posted', async () => {
    const host = await inApp({ manifest: { capabilities: ['haptic', 'backend', 'ads.rewarded'], backend: { kind: 'firebase', functions: ['submit'] } } });

    expect(Leaderboard.isSupported()).toBe(false);
    expect(error(() => Leaderboard.open())).toMatchObject({ name: 'MiniappError', code: 'not_declared' });
    expect(host.methods()).toEqual(['app.ready']);
    expect(host.leaderboardOpen).toBe(false);
  });

  it('throws unsupported when the manifest declares it and the app cannot serve it', async () => {
    const host = await inApp({ unsupported: ['leaderboard'] });

    expect(Leaderboard.isSupported()).toBe(false);
    expect(error(() => Leaderboard.open())).toMatchObject({ code: 'unsupported' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('throws not_ready before the handshake, and is supported once it is done', async () => {
    const host = await inApp({}, { readied: false });

    expect(Leaderboard.isSupported()).toBe(false);
    expect(error(() => Leaderboard.open())).toMatchObject({ code: 'not_ready' });
    expect(host.methods()).toEqual([]);

    await App.ready();
    expect(Leaderboard.isSupported()).toBe(true);
  });

  it('is granted by no other capability: a page that declares every other one still gets not_declared', async () => {
    await inApp({ manifest: { capabilities: ['haptic', 'link', 'map', 'miniapp', 'share', 'analytics', 'shell', 'backend', 'ads.rewarded'], backend: { kind: 'firebase', functions: ['submit'] } } });

    expect(error(() => Leaderboard.open())).toMatchObject({ code: 'not_declared' });
  });

  it('hides the page while the ranking shows, and shows it again when the player comes back', async () => {
    const host = await inApp();
    const visibility: boolean[] = [];
    App.subscribe('app.visibility', ({ visible }) => visibility.push(visible));

    Leaderboard.open();
    expect(host.leaderboardOpen).toBe(true);
    expect(visibility).toEqual([false]);

    host.closeLeaderboard();
    expect(host.leaderboardOpen).toBe(false);
    expect(visibility).toEqual([false, true]);
  });

  it('hides the page once for one ranking, however many times the page asks while it is open', async () => {
    const host = await inApp();
    const visibility: boolean[] = [];
    App.subscribe('app.visibility', ({ visible }) => visibility.push(visible));

    Leaderboard.open();
    Leaderboard.open();
    host.closeLeaderboard();
    host.closeLeaderboard();

    expect(visibility).toEqual([false, true]);
  });

  it('opens again after the player came back', async () => {
    const host = await inApp();
    const visibility: boolean[] = [];
    App.subscribe('app.visibility', ({ visible }) => visibility.push(visible));

    Leaderboard.open();
    host.closeLeaderboard();
    Leaderboard.open();

    expect(visibility).toEqual([false, true, false]);
    expect(host.leaderboardOpen).toBe(true);
  });

  it('does not hide a page whose host never granted the ranking', async () => {
    const host = await inApp({ manifest: { capabilities: ['haptic'] } });
    const visibility = vi.fn();
    App.subscribe('app.visibility', visibility);

    expect(error(() => Leaderboard.open())).toMatchObject({ code: 'not_declared' });

    expect(visibility).not.toHaveBeenCalled();
    expect(host.leaderboardOpen).toBe(false);
  });
});
