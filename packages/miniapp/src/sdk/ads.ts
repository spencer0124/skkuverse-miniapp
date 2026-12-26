import { parseRewardOutcome, type RewardOutcome } from '../protocol/ads';
import { channel, checkRequest, isCallable, MiniappError, request, subscribe } from '../transport';

export interface ShowRewardedOptions {
  /** Where the page offers the ad: `[a-z][a-z0-9-]{0,31}`, such as `revive`. The app holds the ad unit for it. */
  placement: string;
  /**
   * Abort to stop waiting: the call rejects with `cancelled` and the app is told. The app shows no ad that has not
   * started, and keeps the grant of one that has. After the app's ack this is the only way out of the wait: the call
   * has no timeout then.
   */
  signal?: AbortSignal;
}

/**
 * Rewarded ads. The page draws the offer and states the reward, the app runs the ad and decides the grant, and the
 * answer says which. Needs the `ads.rewarded` capability.
 */
export const Ads = {
  /** Whether the app shows rewarded ads for this page: true once `App.ready()` has resolved and the app grants `ads.rewarded`. */
  isSupported: () => isCallable('ads.showRewarded'),

  /**
   * Whether an ad for `placement` is loaded and ready to show now. False until the app says so, and while the page
   * cannot call it. The app preloads, so a page draws its offer only while this is true.
   */
  isAvailable: (placement: string): boolean => isCallable('ads.showRewarded') && channel().adsAvailable.get(placement) === true,

  /**
   * Call `handler` whenever the app says an ad for `placement` became ready or stopped being ready, and stop with the
   * function it returns. It is not called for the state the page already has: read `isAvailable` for that.
   */
  subscribeAvailability(placement: string, handler: (available: boolean) => void): () => void {
    return subscribe('ads.availability', (event) => {
      if (event.placement === placement) handler(event.available);
    });
  },

  /**
   * Show a rewarded ad. Resolves `{ granted: true, rewardId }` when the app grants the reward, and
   * `{ granted: false, reason }` for everything else that can happen to an ad: the player closed it (`dismissed`),
   * none was ready (`no_fill`), the app paced it or an ad is already waiting (`rate_limited`) or the app cannot show
   * it (`unavailable`). A decline is a result, so a page reads it with an `if`. Show the reward only when `granted`
   * is true. A script in the page can forge `granted`, so it is display state and never proof: for a reward with value,
   * such as points or a prize, pass the `rewardId` to your backend, which confirms it. A reward that costs nothing if
   * faked, such as continuing a run, needs no backend.
   *
   * A second call while one is waiting on the app resolves `rate_limited` at once and posts nothing, so a double tap
   * asks for one ad. It still rejects what any call rejects first: `not_ready`, `not_declared`, `invalid_params`, and
   * `cancelled` for a `signal` that has already aborted.
   *
   * Once the app has acked, it waits for the app's one response with no timeout: the page is hidden while the ad
   * runs, and a clock that fired would void an ad the player watched. An app that never acks still rejects it
   * `internal` after the ack window. It rejects only when the call could not complete (`busy` while another ad
   * shows, `cancelled`, `internal`), and when the app answers with something that is no outcome. Never read a
   * rejection as a grant.
   */
  async showRewarded({ placement, signal }: ShowRewardedOptions): Promise<RewardOutcome> {
    const ch = channel();
    if (ch.adWaiting) {
      checkRequest('ads.showRewarded', { placement }, signal);
      return { granted: false, reason: 'rate_limited' };
    }
    ch.adWaiting = true;
    try {
      const outcome = parseRewardOutcome(await request('ads.showRewarded', { placement }, { signal }));
      if (outcome === null) throw new MiniappError({ code: 'internal', message: 'ads.showRewarded was answered with something that is no outcome' });
      return outcome;
    } finally {
      ch.adWaiting = false;
    }
  },
};
