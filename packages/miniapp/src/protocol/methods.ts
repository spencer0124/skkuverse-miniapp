import type { RewardOutcome } from './ads';
import { capabilityState, type Capability, type CapabilityMap, type CapabilityState } from './capability';
import { guards } from './params';

/**
 * What unlocks a method: a capability the page's manifest declares, or
 * `every-page`, which no manifest has to declare because the host serves it
 * to any page it hosts. The presentation grants nothing: it only picks the
 * host's bar.
 * WHY: a page cannot detect `every-page`, because the host's map has no key for it. Protocol 3 therefore closes the
 * set: a host that speaks protocol 3 serves every `every-page` method. A later method that every page may use takes
 * a capability key of its own, which a page reads from the host's map, and `test/methods.test.ts` pins the set.
 */
export type Grant = Capability | 'every-page';

interface Entry {
  /** `<namespace>.<verb>`. */
  readonly name: `${string}.${string}`;
  readonly grant: Grant;
  /** The limit on `JSON.stringify(params)`, in UTF-8 bytes. */
  readonly maxParamsBytes: number;
  /** The params rebuilt from their declared fields, or null to drop the message. */
  readonly guard: (params: Record<string, unknown>) => object | null;
}

/** The page sends it and forgets. There is no answer, so there is no timeout. */
interface NotifyEntry extends Entry {
  readonly kind: 'notify';
}

/** The page awaits exactly one response. */
interface RequestEntry extends Entry {
  readonly kind: 'request';
  /**
   * How long the page waits for the response, counted from the ack, or `null` to wait for it with no clock. A
   * notification has no such field, so the type refuses one there.
   */
  readonly timeoutMs: number | null;
}

const SMALL = 2_048;

/**
 * How long a page waits for the app to ack a request before it gives up on it.
 * EVIDENCE: `@webview-bridge/web` 1.9.0, the bridge under Apps in Toss's web SDK, defaults its call timeout to 2 s
 * (`linkBridge`, `timeout: 2e3`) and ends it when native emits `nativeCallAck`. Apps in Toss itself passes `timeout: 0`,
 * so the figure is that library's default and not one measured here. The bridge round trip is local.
 */
export const ACK_TIMEOUT_MS = 2_000;

/**
 * EVIDENCE: Firebase's callable client gives up after 70 s by default
 * (`HttpsCallableOptions.timeout`, firebase.google.com/docs/reference/js/functions.httpscallableoptions).
 * The page waits longer, so the host's own `backend` error reaches it first.
 */
const BACKEND_CALL_TIMEOUT_MS = 75_000;

/**
 * WHY: a ceiling the app must parse in full before any check. 16 KiB is eight
 * times a small method's limit, enough for a run's result plus a trace of its
 * input. A callable that takes more reads it from storage.
 */
const BACKEND_CALL_MAX_PARAMS_BYTES = 16_384;

/**
 * Every method a page may send. One entry says what unlocks the method, how
 * the page sends it, what it may carry and how long a request waits. The host
 * grants from this table, `parseMessage` validates from it, the SDK's types come
 * from it, and the docs list it, so none of them can disagree about a method.
 */
export const METHODS = [
  /** Tap the device's haptic engine. */
  { name: 'haptic.impact', grant: 'haptic', kind: 'notify', maxParamsBytes: SMALL, guard: guards.hapticImpact },
  /**
   * Open a URL outside the page. `appUrl`, when set, is an app's own scheme
   * (`spotify:track:…`) the app tries first, falling back to `url`.
   */
  { name: 'link.open', grant: 'link', kind: 'notify', maxParamsBytes: SMALL, guard: guards.linkOpen },
  /** Close the page and open the campus map on `place` (`[<kind>:]<placeId>`). */
  { name: 'map.openPlace', grant: 'map', kind: 'notify', maxParamsBytes: SMALL, guard: guards.mapOpenPlace },
  /** Open another registered miniapp: `<id>[/path]`. */
  { name: 'miniapp.open', grant: 'miniapp', kind: 'notify', maxParamsBytes: SMALL, guard: guards.miniappOpen },
  /**
   * Open the app's share sheet on `url`, with `text` as the message above it.
   * The sheet's outcome is the user's business: the page is not told.
   */
  { name: 'share.open', grant: 'share', kind: 'notify', maxParamsBytes: SMALL, guard: guards.shareOpen },
  /** Record an analytics event through the app, beside the app's own events. */
  { name: 'analytics.track', grant: 'analytics', kind: 'notify', maxParamsBytes: SMALL, guard: guards.analyticsTrack },
  /**
   * The page has rendered, and the host may deliver what it held back. Every page sends it, whatever its manifest
   * declares.
   */
  { name: 'app.ready', grant: 'every-page', kind: 'notify', maxParamsBytes: SMALL, guard: guards.appReady },
  /** Close the page. */
  { name: 'app.close', grant: 'every-page', kind: 'notify', maxParamsBytes: SMALL, guard: guards.appClose },
  /**
   * Say whether the page handles Android's back button itself. While `enabled`, the host sends `app.back` and skips
   * its default.
   */
  { name: 'app.interceptBack', grant: 'every-page', kind: 'notify', maxParamsBytes: SMALL, guard: guards.appInterceptBack },
  /** Change the shell mid-session. `bar` is layout, so only the manifest sets it. */
  { name: 'shell.set', grant: 'shell', kind: 'notify', maxParamsBytes: SMALL, guard: guards.shellSet },
  /**
   * Call one of the callables the manifest's `backend.functions` lists. The host
   * calls it for the page and answers with its result, so the page holds no credential.
   */
  {
    name: 'backend.call',
    grant: 'backend',
    kind: 'request',
    timeoutMs: BACKEND_CALL_TIMEOUT_MS,
    maxParamsBytes: BACKEND_CALL_MAX_PARAMS_BYTES,
    guard: guards.backendCall,
  },
  /**
   * Show a rewarded ad for `placement`. The page draws the offer, the host runs
   * the ad and decides the grant, and the answer says which.
   * WHY: no clock after the ack. The ad is full screen and the page is hidden while it runs, so no timer in the page
   * measures it, and one that fired would void an ad the player watched. The host owes the one response, and the
   * page's `signal` is the only way out.
   */
  {
    name: 'ads.showRewarded',
    grant: 'ads.rewarded',
    kind: 'request',
    timeoutMs: null,
    maxParamsBytes: SMALL,
    guard: guards.adsShowRewarded,
  },
  /**
   * Open the app's native ranking screen. The page is hidden while it shows, so the host sends `app.visibility`,
   * and the player's return is the only answer the page gets.
   * WHY: a notification, not a request that resolves when the screen closes. The page has nothing to do on
   * closing that `app.visibility { visible: true }` does not already tell it, and a request needs a timeout while a
   * player may stay on a ranking as long as they like.
   */
  { name: 'leaderboard.open', grant: 'leaderboard', kind: 'notify', maxParamsBytes: SMALL, guard: guards.leaderboardOpen },
] as const satisfies readonly (NotifyEntry | RequestEntry)[];

export type MethodEntry = (typeof METHODS)[number];
export type Method = MethodEntry['name'];
export type NotifyMethod = Extract<MethodEntry, { kind: 'notify' }>['name'];
export type RequestMethod = Extract<MethodEntry, { kind: 'request' }>['name'];

type ParamsOf<M extends Method> = NonNullable<ReturnType<Extract<MethodEntry, { name: M }>['guard']>>;

/** The params each notification carries, keyed by method. */
export type NotifyParams = { [M in NotifyMethod]: ParamsOf<M> };
/** The params each request carries, keyed by method. */
export type RequestParams = { [M in RequestMethod]: ParamsOf<M> };

/** What a successful response carries as `result`, for each request method. A new request method fails to compile here until it names its result. */
interface ResultOf {
  'backend.call': unknown;
  'ads.showRewarded': RewardOutcome;
}

/** The `result` of each request's successful response, keyed by method. */
export type RequestResults = { [M in RequestMethod]: ResultOf[M] };

const BY_NAME: ReadonlyMap<string, MethodEntry> = new Map(METHODS.map((entry) => [entry.name, entry]));

/** The entry for `name`, or undefined for a name no page may send. */
export function findMethod(name: string): MethodEntry | undefined {
  return BY_NAME.get(name);
}

/** The largest params any method accepts, which bounds a message before it is parsed. */
export const MAX_PARAMS_BYTES = Math.max(...METHODS.map((entry) => entry.maxParamsBytes));

/** What a host knows about the page it hosts. */
export interface PageGrants {
  readonly capabilities: CapabilityMap;
}

/**
 * Whether the host serves `entry` to this page: `granted`, or the reason it
 * does not. An `every-page` method is always `granted`.
 */
export function grantState(entry: MethodEntry, page: PageGrants): CapabilityState {
  if (entry.grant === 'every-page') return 'granted';
  return capabilityState(page.capabilities, entry.grant);
}
