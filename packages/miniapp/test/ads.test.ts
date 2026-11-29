import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Ads, App, MiniappError, type RewardOutcome } from '../src';
import { ACK_TIMEOUT_MS, parseRewardOutcome, PLACEMENT_PATTERN, REWARD_DECLINES } from '../src/protocol';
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** How the host's ads behave in a case: the `ads.showRewarded` handler, and the placements with an ad loaded. */
interface Ads {
  showRewarded?(params: { placement: string }): RewardOutcome | Promise<RewardOutcome>;
  available?: Readonly<Record<string, boolean>>;
}

/** The app hosting a page that declares `ads.rewarded`, and the page past its handshake unless it says not. */
async function inApp(ads: Ads = {}, options: FakeHostOptions = {}, { readied = true }: { readied?: boolean } = {}) {
  const { showRewarded } = ads;
  const host = createFakeHost({
    manifest: { presentation: 'game', capabilities: ['ads.rewarded'] },
    handlers: showRewarded ? { 'ads.showRewarded': ({ placement }) => showRewarded({ placement }) } : {},
    adsAvailable: ads.available,
    ...options,
  });
  hosts.push(host);
  host.install();
  if (readied) await App.ready();
  return host;
}

const GRANT: RewardOutcome = { granted: true, rewardId: 'test-reward-1' };

const hostSaid = (host: FakeHost) => host.log.flatMap((entry) => (entry.from === 'host' ? [entry.event] : []));
const posted = (host: FakeHost, method: string) => host.methods().filter((name) => name === method).length;

/** How a promise settled, read without awaiting it, so a test can ask "not yet" at a given time. */
const watch = (promise: Promise<unknown>) => {
  const seen: { done: boolean; value?: unknown; error?: unknown } = { done: false };
  promise.then(
    (value) => Object.assign(seen, { done: true, value }),
    (error: unknown) => Object.assign(seen, { done: true, error }),
  );
  return seen;
};

describe('Ads.showRewarded', () => {
  it('resolves a grant with its rewardId, and only the host\'s script says so', async () => {
    const showRewarded = vi.fn(() => GRANT);
    const host = await inApp({ showRewarded });

    await expect(Ads.showRewarded({ placement: 'revive' })).resolves.toEqual({ granted: true, rewardId: 'test-reward-1' });
    expect(showRewarded).toHaveBeenCalledExactlyOnceWith({ placement: 'revive' });
    expect(host.messages.at(-1)).toEqual({ id: expect.any(String), method: 'ads.showRewarded', params: { placement: 'revive' } });
    expect(hostSaid(host)).toEqual(['ack', 'response']);
  });

  it('records a grant before it answers granted: true, so a backend can check the rewardId the page hands it', async () => {
    const host = await inApp({ showRewarded: () => GRANT });
    let recordedWhenAnswered: unknown;
    win.addEventListener('skkuverse:message', (event) => {
      const message = (event as CustomEvent<{ ok?: boolean }>).detail;
      if (message.ok === true) recordedWhenAnswered = [...host.grants];
    });

    const outcome = await Ads.showRewarded({ placement: 'revive' });

    expect(outcome).toEqual(GRANT);
    expect(recordedWhenAnswered).toEqual([{ placement: 'revive', rewardId: 'test-reward-1' }]);
  });

  it('records no grant for a decline', async () => {
    const host = await inApp({ showRewarded: () => ({ granted: false, reason: 'dismissed' }) });

    await Ads.showRewarded({ placement: 'revive' });

    expect(host.grants).toEqual([]);
  });

  it.each(REWARD_DECLINES)('resolves a decline with the reason %s, as a result and not an error', async (reason) => {
    await inApp({ showRewarded: () => ({ granted: false, reason }) });

    await expect(Ads.showRewarded({ placement: 'revive' })).resolves.toEqual({ granted: false, reason });
  });

  it('tells a grant from a decline by `granted`, so a page that reads it with an if never rewards a decline', async () => {
    await inApp({ showRewarded: vi.fn().mockReturnValueOnce({ granted: false, reason: 'dismissed' }).mockReturnValueOnce(GRANT) });
    const rewarded: string[] = [];

    for (let ask = 0; ask < 2; ask++) {
      const outcome = await Ads.showRewarded({ placement: 'revive' });
      if (outcome.granted) rewarded.push(outcome.rewardId);
    }

    expect(rewarded).toEqual(['test-reward-1']);
  });

  it('answers every ad with unavailable on a host that scripted nothing', async () => {
    await inApp();

    await expect(Ads.showRewarded({ placement: 'revive' })).resolves.toEqual({ granted: false, reason: 'unavailable' });
  });

  it('waits for an ad that takes time', async () => {
    vi.useFakeTimers();
    await inApp({ showRewarded: async () => GRANT }, { failures: { 'ads.showRewarded': { slowMs: 30_000 } } });
    const seen = watch(Ads.showRewarded({ placement: 'revive' }));

    await vi.advanceTimersByTimeAsync(29_999);
    expect(seen.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(seen.value).toEqual(GRANT);
  });

  it('keeps only the two fields of an outcome, so an extra one the host sends reaches no page', async () => {
    const host = await inApp();
    host.fail({ 'ads.showRewarded': 'dropped' });
    const seen = watch(Ads.showRewarded({ placement: 'revive' }));
    const id = (host.messages.at(-1) as { id: string }).id;

    (win.skkuverse as { receive(json: string): void }).receive(JSON.stringify({ id, ok: true, result: { granted: true, rewardId: 'r-1', coins: 1_000_000 } }));
    await host.flush();

    expect(seen.value).toStrictEqual({ granted: true, rewardId: 'r-1' });
  });

  it.each([
    ['null', null],
    ['a string', 'granted'],
    ['a number', 1],
    ['a list', [true]],
    ['an empty object', {}],
    ['granted with no rewardId', { granted: true }],
    ['granted with an empty rewardId', { granted: true, rewardId: '' }],
    ['granted with a rewardId that is no string', { granted: true, rewardId: 7 }],
    ['granted with a rewardId over 512 characters', { granted: true, rewardId: 'r'.repeat(513) }],
    ['a granted that is a string', { granted: 'true', rewardId: 'r-1' }],
    ['a granted that is 1', { granted: 1, rewardId: 'r-1' }],
    ['a decline with no reason', { granted: false }],
    ['a decline with a reason the page does not know', { granted: false, reason: 'because' }],
    ['a decline with a reason that is no string', { granted: false, reason: 3 }],
    ['a reason and no granted', { reason: 'dismissed' }],
  ])('rejects internal, and grants nothing, when the host answers %s', async (_label, result) => {
    const host = await inApp();
    host.fail({ 'ads.showRewarded': 'dropped' });
    const seen = watch(Ads.showRewarded({ placement: 'revive' }));
    const id = (host.messages.at(-1) as { id: string }).id;

    (win.skkuverse as { receive(json: string): void }).receive(JSON.stringify({ id, ok: true, result }));
    await host.flush();

    expect(seen.value).toBeUndefined();
    expect(seen.error).toBeInstanceOf(MiniappError);
    expect(seen.error).toMatchObject({ code: 'internal' });
  });

  it('accepts a rewardId of exactly 512 characters', () => {
    expect(parseRewardOutcome({ granted: true, rewardId: 'r'.repeat(512) })).toEqual({ granted: true, rewardId: 'r'.repeat(512) });
  });

  const BROKEN_SCRIPTS: [string, () => RewardOutcome | Promise<RewardOutcome>][] = [
    [
      'throws',
      () => {
        throw new RangeError('the ad script broke');
      },
    ],
    ['rejects', () => Promise.reject(new RangeError('the ad script broke'))],
  ];

  it.each(BROKEN_SCRIPTS)('rejects internal, with no grant, when the host\'s ad script %s, instead of leaving the page to its timeout', async (_how, showRewarded) => {
    const host = await inApp({ showRewarded });

    const error = await Ads.showRewarded({ placement: 'revive' }).then(
      () => {
        throw new Error('the call resolved');
      },
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(MiniappError);
    expect(error).toMatchObject({ code: 'internal', message: 'the ad script broke' });
    expect(hostSaid(host)).toEqual(['ack', 'response']);
  });

  it.each(['busy', 'internal'] as const)('rejects %s when the host fails the call itself, which is no decline and no grant', async (code) => {
    const showRewarded = vi.fn(() => GRANT);
    await inApp({ showRewarded }, { failures: { 'ads.showRewarded': code } });

    await expect(Ads.showRewarded({ placement: 'revive' })).rejects.toMatchObject({ name: 'MiniappError', code });
    expect(showRewarded).not.toHaveBeenCalled();
  });

  it.each(['Revive', 'double_coins', '1st', '', 'a'.repeat(33), 'two words'])('refuses the placement %j before anything is sent', async (placement) => {
    const host = await inApp();

    await expect(Ads.showRewarded({ placement })).rejects.toMatchObject({ code: 'invalid_params' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it.each(['revive', 'double-coins', 'a', 'a'.repeat(32), 'level-2-bonus'])('takes the placement %j', async (placement) => {
    expect(PLACEMENT_PATTERN.test(placement)).toBe(true);
    const host = await inApp();

    await Ads.showRewarded({ placement });

    expect(posted(host, 'ads.showRewarded')).toBe(1);
  });

  it('rejects not_declared for a page that does not declare ads.rewarded, and sends nothing', async () => {
    const host = createFakeHost({ manifest: { presentation: 'game', capabilities: ['haptic'] } });
    hosts.push(host);
    host.install();
    await App.ready();

    expect(Ads.isSupported()).toBe(false);
    await expect(Ads.showRewarded({ placement: 'revive' })).rejects.toMatchObject({ code: 'not_declared' });
    expect(host.methods()).toEqual(['app.ready']);
  });

  it('rejects unsupported for an app that cannot show ads, and not_ready before the handshake', async () => {
    const host = createFakeHost({ manifest: { presentation: 'game', capabilities: ['ads.rewarded'] }, unsupported: ['ads.rewarded'] });
    hosts.push(host);
    host.install();
    await expect(Ads.showRewarded({ placement: 'revive' })).rejects.toMatchObject({ code: 'not_ready' });
    await App.ready();
    await expect(Ads.showRewarded({ placement: 'revive' })).rejects.toMatchObject({ code: 'unsupported' });
  });
});

describe('Ads.showRewarded, with an ad already waiting', () => {
  /** An ad that ends when the test says so: the host holds it open. */
  function slowAd() {
    const ends: ((outcome: RewardOutcome) => void)[] = [];
    const showRewarded = vi.fn(() => new Promise<RewardOutcome>((resolve) => ends.push(resolve)));
    return { showRewarded, finish: (outcome: RewardOutcome = GRANT) => ends.shift()!(outcome) };
  }

  it('refuses a second concurrent call itself: it resolves rate_limited and posts nothing, and the first ad still grants', async () => {
    const ad = slowAd();
    const host = await inApp({ showRewarded: ad.showRewarded });
    const first = watch(Ads.showRewarded({ placement: 'revive' }));
    const second = watch(Ads.showRewarded({ placement: 'revive' }));
    const third = watch(Ads.showRewarded({ placement: 'double-coins' }));
    await host.flush();

    expect(second.value).toEqual({ granted: false, reason: 'rate_limited' });
    expect(third.value).toEqual({ granted: false, reason: 'rate_limited' });
    expect(posted(host, 'ads.showRewarded')).toBe(1);
    expect(ad.showRewarded).toHaveBeenCalledOnce();
    expect(first.done).toBe(false);

    ad.finish();
    await host.flush();

    expect(first.value).toEqual(GRANT);
    expect(host.grants).toEqual([{ placement: 'revive', rewardId: 'test-reward-1' }]);
  });

  it('asks for one ad on a double tap that calls it twice in one tick', async () => {
    const ad = slowAd();
    const host = await inApp({ showRewarded: ad.showRewarded });

    const taps = [Ads.showRewarded({ placement: 'revive' }), Ads.showRewarded({ placement: 'revive' })];
    await host.flush();
    ad.finish();
    const outcomes = await Promise.all(taps);

    expect(outcomes.filter((outcome) => outcome.granted)).toHaveLength(1);
    expect(posted(host, 'ads.showRewarded')).toBe(1);
  });

  it.each([
    ['grants', GRANT],
    ['is dismissed', { granted: false, reason: 'dismissed' } as const],
  ])('takes the next call once the ad %s', async (_how, outcome) => {
    const ad = slowAd();
    const host = await inApp({ showRewarded: ad.showRewarded });
    const first = Ads.showRewarded({ placement: 'revive' });
    await host.flush();
    ad.finish(outcome);
    await first;

    const next = watch(Ads.showRewarded({ placement: 'revive' }));
    await host.flush();
    ad.finish({ granted: true, rewardId: 'test-reward-2' });
    await host.flush();

    expect(posted(host, 'ads.showRewarded')).toBe(2);
    expect(next.value).toEqual({ granted: true, rewardId: 'test-reward-2' });
  });

  it('still refuses what the gate refuses before it answers rate_limited: a bad placement, and a signal that already aborted', async () => {
    const ad = slowAd();
    const host = await inApp({ showRewarded: ad.showRewarded });
    watch(Ads.showRewarded({ placement: 'revive' }));
    await host.flush();

    const badPlacement = watch(Ads.showRewarded({ placement: 'Revive' }));
    const aborted = watch(Ads.showRewarded({ placement: 'revive', signal: AbortSignal.abort() }));
    await host.flush();

    expect(badPlacement.error).toMatchObject({ code: 'invalid_params' });
    expect(aborted.error).toMatchObject({ code: 'cancelled' });
    expect(posted(host, 'ads.showRewarded')).toBe(1);
  });

  it('rejects not_ready for a second call made before ready(), as it does the first, and not rate_limited', async () => {
    const host = await inApp({ showRewarded: () => GRANT }, {}, { readied: false });

    const calls = [watch(Ads.showRewarded({ placement: 'revive' })), watch(Ads.showRewarded({ placement: 'revive' }))];
    await host.flush();

    expect(calls.map((call) => (call.error as MiniappError).code)).toEqual(['not_ready', 'not_ready']);
    expect(host.methods()).toEqual([]);
  });

  it.each(['internal', 'busy'] as const)('takes the next call once the host answered the last with %s', async (code) => {
    const host = await inApp({ showRewarded: () => GRANT });
    host.fail({ 'ads.showRewarded': code }, { once: true });
    await expect(Ads.showRewarded({ placement: 'revive' })).rejects.toMatchObject({ code });

    await expect(Ads.showRewarded({ placement: 'revive' })).resolves.toEqual(GRANT);
    expect(posted(host, 'ads.showRewarded')).toBe(2);
  });

  it('takes the next call once the page cancelled the first, and the host that is still showing that ad refuses it busy', async () => {
    const ad = slowAd();
    const host = await inApp({ showRewarded: ad.showRewarded });
    const controller = new AbortController();
    const first = watch(Ads.showRewarded({ placement: 'revive', signal: controller.signal }));
    await host.flush();
    controller.abort();
    await host.flush();
    expect(first.error).toMatchObject({ code: 'cancelled' });

    const second = watch(Ads.showRewarded({ placement: 'revive' }));
    await host.flush();

    expect(posted(host, 'ads.showRewarded')).toBe(2);
    expect(second.error).toMatchObject({ code: 'busy' });
    expect(ad.showRewarded).toHaveBeenCalledOnce();
  });
});

describe('Ads.showRewarded, when the page gives up', () => {
  it('rejects cancelled when the signal aborts mid-ad and tells the host, which keeps and records the grant of an ad the player finished', async () => {
    let finishAd!: (outcome: RewardOutcome) => void;
    const host = await inApp({ showRewarded: () => new Promise<RewardOutcome>((resolve) => (finishAd = resolve)) });
    const controller = new AbortController();
    const seen = watch(Ads.showRewarded({ placement: 'revive', signal: controller.signal }));
    await host.flush();
    expect(hostSaid(host)).toEqual(['ack']);

    controller.abort();
    finishAd(GRANT);
    await host.flush();

    expect(seen.error).toMatchObject({ code: 'cancelled' });
    expect(seen.value).toBeUndefined();
    expect(host.methods().at(-1)).toBe('cancel');
    expect(hostSaid(host)).toEqual(['ack']);
    expect(host.grants).toEqual([{ placement: 'revive', rewardId: 'test-reward-1' }]);
  });

  it('rejects at once for a signal that is already aborted, and shows no ad', async () => {
    const showRewarded = vi.fn(() => GRANT);
    const host = await inApp({ showRewarded });

    await expect(Ads.showRewarded({ placement: 'revive', signal: AbortSignal.abort() })).rejects.toMatchObject({ code: 'cancelled' });
    expect(host.methods()).toEqual(['app.ready']);
    expect(showRewarded).not.toHaveBeenCalled();
  });

  it('shows no ad the host took after the page gave up: the ack window ended, the page cancelled, and the host drops the late request', async () => {
    vi.useFakeTimers();
    const showRewarded = vi.fn(() => GRANT);
    const host = await inApp({ showRewarded }, { failures: { 'ads.showRewarded': { lateMs: ACK_TIMEOUT_MS + 1_500 } } });
    const seen = watch(Ads.showRewarded({ placement: 'revive' }));

    await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS);
    expect(seen.error).toMatchObject({ code: 'internal' });
    expect(host.methods().at(-1)).toBe('cancel');

    await vi.advanceTimersByTimeAsync(10_000);

    expect(showRewarded).not.toHaveBeenCalled();
    expect(hostSaid(host)).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('shows no ad for a request cancelled before its ad started, and records no grant', async () => {
    vi.useFakeTimers();
    const showRewarded = vi.fn(() => GRANT);
    const host = await inApp({ showRewarded }, { failures: { 'ads.showRewarded': { slowMs: 5_000 } } });
    const controller = new AbortController();
    const seen = watch(Ads.showRewarded({ placement: 'revive', signal: controller.signal }));
    await vi.advanceTimersByTimeAsync(1_000);

    controller.abort();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(seen.error).toMatchObject({ code: 'cancelled' });
    expect(showRewarded).not.toHaveBeenCalled();
    expect(host.grants).toEqual([]);
    expect(hostSaid(host)).toEqual(['ack']);
  });

  it('shows the ad of a request the host took in time, for a page that has not given up', async () => {
    vi.useFakeTimers();
    const showRewarded = vi.fn(() => GRANT);
    await inApp({ showRewarded }, { failures: { 'ads.showRewarded': { lateMs: 500 } } });
    const seen = watch(Ads.showRewarded({ placement: 'revive' }));

    await vi.advanceTimersByTimeAsync(600);

    expect(showRewarded).toHaveBeenCalledOnce();
    expect(seen.value).toEqual(GRANT);
  });
});

describe('Ads.showRewarded, once the host acked', () => {
  it('has no clock after the ack: an ad that ends 150 s later is granted, and the page never gave up', async () => {
    vi.useFakeTimers();
    const host = await inApp({ showRewarded: () => new Promise<RewardOutcome>((resolve) => setTimeout(() => resolve(GRANT), 150_000)) });
    const seen = watch(Ads.showRewarded({ placement: 'revive' }));

    await vi.advanceTimersByTimeAsync(149_999);
    expect(seen.done).toBe(false);
    expect(host.methods()).not.toContain('cancel');
    await vi.advanceTimersByTimeAsync(1);

    expect(seen.value).toEqual(GRANT);
    expect(host.methods()).not.toContain('cancel');
    expect(host.grants).toEqual([{ placement: 'revive', rewardId: 'test-reward-1' }]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('holds no timer once the host acked, so nothing in the page can end the wait', async () => {
    vi.useFakeTimers();
    const host = await inApp({ showRewarded: () => GRANT }, { failures: { 'ads.showRewarded': 'timeout' } });
    const seen = watch(Ads.showRewarded({ placement: 'revive' }));
    await host.flush();
    expect(hostSaid(host)).toEqual(['ack']);

    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(24 * 3_600_000);

    expect(seen.done).toBe(false);
    expect(host.methods()).not.toContain('cancel');
  });

  it('still waits an hour after the ack, and grants when the host answers', async () => {
    vi.useFakeTimers();
    await inApp({ showRewarded: () => GRANT }, { failures: { 'ads.showRewarded': { slowMs: 3_600_000 } } });
    const seen = watch(Ads.showRewarded({ placement: 'revive' }));

    await vi.advanceTimersByTimeAsync(3_599_999);
    expect(seen.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(seen.value).toEqual(GRANT);
  });

  it('still lets the caller cancel a wait that has no clock: the host is told, and the call rejects cancelled', async () => {
    vi.useFakeTimers();
    const host = await inApp({ showRewarded: () => new Promise<RewardOutcome>(() => {}) });
    const controller = new AbortController();
    const seen = watch(Ads.showRewarded({ placement: 'revive', signal: controller.signal }));
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(seen.done).toBe(false);

    controller.abort();
    await host.flush();

    expect(seen.error).toMatchObject({ code: 'cancelled' });
    expect(host.methods().at(-1)).toBe('cancel');
  });

  it('keeps the ack window: a host that never acks rejects internal at 2 s and is told to drop the request', async () => {
    vi.useFakeTimers();
    const host = await inApp({ showRewarded: () => GRANT }, { failures: { 'ads.showRewarded': 'dropped' } });
    const seen = watch(Ads.showRewarded({ placement: 'revive' }));

    await vi.advanceTimersByTimeAsync(ACK_TIMEOUT_MS - 1);
    expect(seen.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    expect(seen.error).toMatchObject({ code: 'internal' });
    expect(host.methods().at(-1)).toBe('cancel');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('Ads availability', () => {
  it('is false before the page is ready, and true after it for a placement the host has an ad for', async () => {
    await inApp({ available: { revive: true } }, {}, { readied: false });
    expect(Ads.isAvailable('revive')).toBe(false);

    await App.ready();

    expect(Ads.isAvailable('revive')).toBe(true);
    expect(Ads.isAvailable('double-coins')).toBe(false);
  });

  it('tells a page that asks late, after the host sent it, and reads false for a placement it never sent', async () => {
    const host = await inApp({ available: { revive: true, 'double-coins': false } });

    expect(Ads.isAvailable('revive')).toBe(true);
    expect(Ads.isAvailable('double-coins')).toBe(false);
    expect(Ads.isAvailable('never-sent')).toBe(false);
    host.send('ads.availability', { placement: 'double-coins', available: true });
    expect(Ads.isAvailable('double-coins')).toBe(true);
  });

  it('follows each change the host sends, for the placement it names', async () => {
    const host = await inApp({ available: { revive: false } });
    const seen: boolean[] = [];
    Ads.subscribeAvailability('revive', (available) => seen.push(available));

    host.send('ads.availability', { placement: 'revive', available: true });
    expect(Ads.isAvailable('revive')).toBe(true);
    host.send('ads.availability', { placement: 'revive', available: false });
    expect(Ads.isAvailable('revive')).toBe(false);

    expect(seen).toEqual([true, false]);
  });

  it('keeps one placement\'s subscribers from hearing another\'s changes', async () => {
    const host = await inApp();
    const revive = vi.fn();
    const double = vi.fn();
    Ads.subscribeAvailability('revive', revive);
    Ads.subscribeAvailability('double-coins', double);

    host.send('ads.availability', { placement: 'double-coins', available: true });

    expect(revive).not.toHaveBeenCalled();
    expect(double).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('stops calling a handler once it unsubscribed, and keeps the state', async () => {
    const host = await inApp();
    const handler = vi.fn();
    const off = Ads.subscribeAvailability('revive', handler);
    host.send('ads.availability', { placement: 'revive', available: true });

    off();
    host.send('ads.availability', { placement: 'revive', available: false });

    expect(handler).toHaveBeenCalledOnce();
    expect(Ads.isAvailable('revive')).toBe(false);
  });

  it('is announced before ready() and still reaches a subscriber that attached first', async () => {
    const host = await inApp({ available: { revive: true } }, {}, { readied: false });
    const seen: boolean[] = [];
    Ads.subscribeAvailability('revive', (available) => seen.push(available));

    await App.ready();

    expect(seen).toEqual([true]);
    expect(hostSaid(host)).toEqual(['ads.availability']);
  });

  it('ignores an event that is malformed or names no placement', async () => {
    const host = await inApp();
    const handler = vi.fn();
    Ads.subscribeAvailability('revive', handler);

    host.send('ads.availability', { placement: 'revive', available: 'yes' } as never);
    host.send('ads.availability', { placement: 'Revive', available: true } as never);
    host.send('ads.availability', { available: true } as never);
    host.send('ads.availability', { placement: 7, available: true } as never);
    host.send('ads.availability', null as never);

    expect(handler).not.toHaveBeenCalled();
    expect(Ads.isAvailable('revive')).toBe(false);
  });

  it('rebuilds the event from its two fields', async () => {
    const host = await inApp();
    const handler = vi.fn();
    Ads.subscribeAvailability('revive', handler);

    host.send('ads.availability', { placement: 'revive', available: true, bonus: 1 } as never);

    expect(handler).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('is false for a page that does not declare ads.rewarded, whatever the host sends', async () => {
    const host = createFakeHost({ manifest: { presentation: 'game', capabilities: ['haptic'] } });
    hosts.push(host);
    host.install();
    await App.ready();

    host.send('ads.availability', { placement: 'revive', available: true });

    expect(Ads.isAvailable('revive')).toBe(false);
    expect(Ads.isSupported()).toBe(false);
  });

  it('turns an offer on and off as the host loads the next ad', async () => {
    const host = await inApp({ available: { revive: true } });
    const offerDrawn = () => Ads.isAvailable('revive');
    expect(offerDrawn()).toBe(true);

    host.send('ads.availability', { placement: 'revive', available: false });
    expect(offerDrawn()).toBe(false);
    host.send('ads.availability', { placement: 'revive', available: true });
    expect(offerDrawn()).toBe(true);
  });
});

describe('Ads availability, around an ad the host shows', () => {
  /** An ad that ends when the test says so. */
  function slowAd() {
    let end!: (outcome: RewardOutcome) => void;
    return { showRewarded: () => new Promise<RewardOutcome>((resolve) => (end = resolve)), finish: (outcome: RewardOutcome) => end(outcome) };
  }

  it('turns a placement off as its ad starts and on once the next one would be ready, as the protocol says', async () => {
    const ad = slowAd();
    const host = await inApp({ showRewarded: ad.showRewarded, available: { revive: true, 'double-coins': true } });
    const seen: boolean[] = [];
    Ads.subscribeAvailability('revive', (available) => seen.push(available));
    expect(Ads.isAvailable('revive')).toBe(true);

    const shown = watch(Ads.showRewarded({ placement: 'revive' }));
    await host.flush();

    expect(Ads.isAvailable('revive')).toBe(false);
    expect(Ads.isAvailable('double-coins')).toBe(true);
    expect(seen).toEqual([false]);

    ad.finish(GRANT);
    await host.flush();

    expect(shown.value).toEqual(GRANT);
    expect(Ads.isAvailable('revive')).toBe(true);
    expect(seen).toEqual([false, true]);
    expect(hostSaid(host)).toEqual(['ads.availability', 'ads.availability', 'ack', 'ads.availability', 'response', 'ads.availability']);
  });

  it('brings the placement back after a dismissed ad too, and not after no_fill, which left nothing ready', async () => {
    const outcomes: RewardOutcome[] = [{ granted: false, reason: 'dismissed' }, { granted: false, reason: 'no_fill' }];
    const host = await inApp({ showRewarded: () => outcomes.shift()!, available: { revive: true } });

    await Ads.showRewarded({ placement: 'revive' });
    await host.flush();
    expect(Ads.isAvailable('revive')).toBe(true);

    await Ads.showRewarded({ placement: 'revive' });
    await host.flush();
    expect(Ads.isAvailable('revive')).toBe(false);
  });

  it('says nothing about a placement the script did not declare ready', async () => {
    let grants = 0;
    const host = await inApp({ showRewarded: () => ({ granted: true, rewardId: `test-reward-${++grants}` }), available: { revive: false } });

    await Ads.showRewarded({ placement: 'revive' });
    await Ads.showRewarded({ placement: 'double-coins' });
    await host.flush();

    expect(hostSaid(host).filter((event) => event === 'ads.availability')).toHaveLength(1);
    expect(Ads.isAvailable('revive')).toBe(false);
    expect(Ads.isAvailable('double-coins')).toBe(false);
  });

  it('still brings the placement back for an ad the page stopped waiting for, which the host let finish', async () => {
    const ad = slowAd();
    const host = await inApp({ showRewarded: ad.showRewarded, available: { revive: true } });
    const controller = new AbortController();
    watch(Ads.showRewarded({ placement: 'revive', signal: controller.signal }));
    await host.flush();
    controller.abort();
    await host.flush();
    expect(Ads.isAvailable('revive')).toBe(false);

    ad.finish(GRANT);
    await host.flush();

    expect(Ads.isAvailable('revive')).toBe(true);
  });

  it('sends nothing for an ad that was cancelled before it started', async () => {
    vi.useFakeTimers();
    const host = await inApp({ showRewarded: () => GRANT, available: { revive: true } }, { failures: { 'ads.showRewarded': { slowMs: 5_000 } } });
    const controller = new AbortController();
    watch(Ads.showRewarded({ placement: 'revive', signal: controller.signal }));
    await vi.advanceTimersByTimeAsync(1_000);
    controller.abort();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(Ads.isAvailable('revive')).toBe(true);
    expect(hostSaid(host)).toEqual(['ads.availability', 'ack']);
  });

  it('sends nothing once the host is disposed', async () => {
    const ad = slowAd();
    const host = await inApp({ showRewarded: ad.showRewarded, available: { revive: true } });
    watch(Ads.showRewarded({ placement: 'revive' }));
    await host.flush();
    host.dispose();
    const before = hostSaid(host).length;

    ad.finish(GRANT);
    await host.flush();

    expect(hostSaid(host)).toHaveLength(before);
  });
});

describe('parseRewardOutcome', () => {
  it('knows the four declines the page may be told', () => {
    expect([...REWARD_DECLINES]).toEqual(['dismissed', 'no_fill', 'rate_limited', 'unavailable']);
  });

  it('rebuilds a grant and a decline from their fields', () => {
    expect(parseRewardOutcome({ granted: true, rewardId: 'r', x: 1 })).toStrictEqual({ granted: true, rewardId: 'r' });
    expect(parseRewardOutcome({ granted: false, reason: 'no_fill', x: 1 })).toStrictEqual({ granted: false, reason: 'no_fill' });
  });

  it('does not take a reason from the prototype', () => {
    expect(parseRewardOutcome({ granted: false, reason: 'toString' })).toBeNull();
    expect(parseRewardOutcome({ granted: false, reason: '__proto__' })).toBeNull();
  });
});
