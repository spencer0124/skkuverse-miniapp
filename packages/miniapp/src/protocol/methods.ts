import type { RewardOutcome } from './ads';
import { capabilityState, type Capability, type CapabilityMap, type CapabilityState } from './capability';
import { guards } from './params';

/**
 * What unlocks a method: a capability the page's manifest declares, or
 * `every-page`, which no manifest has to declare because the host serves it
 * to any page it hosts. The presentation grants nothing: it only picks the
 * host's bar.
 * A page cannot detect `every-page`, because the host's map has no key for it. Protocol 3 therefore closes the
 * set: a host that speaks protocol 3 serves every `every-page` method. A later method that every page may use takes
 * a capability key of its own, which a page reads from the host's map, and `test/methods.test.ts` pins the set.
 */
export type Grant = Capability | 'every-page';

interface Entry {
  readonly name: `${string}.${string}`;
  readonly grant: Grant;
  readonly maxParamsBytes: number;
  readonly guard: (params: Record<string, unknown>) => object | null;
}

interface NotifyEntry extends Entry {
  readonly kind: 'notify';
}

interface RequestEntry extends Entry {
  readonly kind: 'request';
  readonly timeoutMs: number | null;
}

const SMALL = 2_048;

/**
 * How long a page waits for the app to ack a request before it gives up on it.
 */
export const ACK_TIMEOUT_MS = 2_000;

/**
 * Firebase's callable client gives up after 70 s by default
 * (`HttpsCallableOptions.timeout`, firebase.google.com/docs/reference/js/functions.httpscallableoptions).
 * The page waits longer, so the host's own `backend` error reaches it first.
 */
const BACKEND_CALL_TIMEOUT_MS = 75_000;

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
   */
  { name: 'leaderboard.open', grant: 'leaderboard', kind: 'notify', maxParamsBytes: SMALL, guard: guards.leaderboardOpen },
] as const satisfies readonly (NotifyEntry | RequestEntry)[];

export type MethodEntry = (typeof METHODS)[number];
export type Method = MethodEntry['name'];
export type NotifyMethod = Extract<MethodEntry, { kind: 'notify' }>['name'];
export type RequestMethod = Extract<MethodEntry, { kind: 'request' }>['name'];

type NamespaceOf<M extends string> = M extends `${infer N}.${string}` ? N : never;

/** The part of a method name before the dot, such as `map` in `map.openPlace`. */
export type MethodNamespace = NamespaceOf<Method>;

/** The name `@skkuverse/miniapp` exports the domain of each method namespace under, such as `CampusMap` for `map`. */
export const SDK_DOMAINS = {
  haptic: 'Haptic',
  link: 'Link',
  map: 'CampusMap',
  miniapp: 'Miniapp',
  share: 'Share',
  analytics: 'Analytics',
  app: 'App',
  shell: 'Shell',
  backend: 'Backend',
  ads: 'Ads',
  leaderboard: 'Leaderboard',
} as const satisfies Record<MethodNamespace, string>;

type ParamsOf<M extends Method> = NonNullable<ReturnType<Extract<MethodEntry, { name: M }>['guard']>>;

/** The params each notification carries, keyed by method. */
export type NotifyParams = { [M in NotifyMethod]: ParamsOf<M> };
/** The params each request carries, keyed by method. */
export type RequestParams = { [M in RequestMethod]: ParamsOf<M> };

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
