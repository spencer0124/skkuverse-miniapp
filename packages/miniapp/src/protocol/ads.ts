/**
 * The name a page gives one place it offers a rewarded ad, such as `revive`. The host maps a placement to an ad unit
 * it holds for the miniapp, and a placement it has no unit for answers `unavailable`.
 * WHY: the manifest does not declare placements. The ad units and what they reward are the owner's revenue
 * configuration, held outside this repository like the rest of a miniapp's registry entry, and a list in the manifest
 * would be a second copy that drifts from it. A placement is a label, never an ad unit id, so a page holds nothing
 * that a test or a production host must tell apart.
 */
export const PLACEMENT_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;

/**
 * Why no reward was granted, for an outcome that is not an error.
 * - `dismissed`: the player closed the ad before it earned the reward.
 * - `no_fill`: no ad was ready to show.
 * - `rate_limited`: another ad is refused now: the host's own pacing, or the SDK, because an ad is already waiting.
 *   Pacing is only ever this decline, never the `rate_limited` error code.
 * - `unavailable`: this host cannot show the placement's ad, or has no unit for it.
 */
export const REWARD_DECLINES = ['dismissed', 'no_fill', 'rate_limited', 'unavailable'] as const;

export type RewardDecline = (typeof REWARD_DECLINES)[number];

/**
 * How one `ads.showRewarded` ended. `granted` is the only value that earns a reward, and only the host sets it. The
 * `rewardId` is opaque to the page: it hands the id to its own backend, which confirms the reward outside the page.
 */
export type RewardOutcome = { granted: true; rewardId: string } | { granted: false; reason: RewardDecline };

const REWARD_ID_MAX = 512;

const DECLINES: ReadonlySet<unknown> = new Set(REWARD_DECLINES);

/**
 * The outcome in a host's answer, rebuilt from its two fields, or null for anything else. Fails closed: a result
 * that is not exactly a grant with an id, or a decline with a known reason, grants nothing.
 */
export function parseRewardOutcome(value: unknown): RewardOutcome | null {
  if (typeof value !== 'object' || value === null) return null;
  const { granted, rewardId, reason } = value as Record<string, unknown>;
  if (granted === true) {
    return typeof rewardId === 'string' && rewardId.length > 0 && rewardId.length <= REWARD_ID_MAX ? { granted: true, rewardId } : null;
  }
  if (granted === false && DECLINES.has(reason)) return { granted: false, reason: reason as RewardDecline };
  return null;
}
