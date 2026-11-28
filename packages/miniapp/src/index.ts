/**
 * The skkuverse miniapp SDK.
 *
 * Every call is a method of a domain: `Haptic.impact()`, `Link.open()`,
 * `Share.open()`. A page awaits `App.ready()` once it has rendered, and every
 * other call throws a `MiniappError` until it resolves. A call the host does not
 * serve throws one too, with `not_declared` when the manifest does not name the
 * capability and `unsupported` when this app cannot serve it, and so does a call
 * outside the app. Each domain's `isSupported()` says which before a page draws
 * the button that makes the call.
 *
 * `@skkuverse/miniapp/protocol` is the contract alone, `@skkuverse/miniapp/react`
 * the root component and hooks, `@skkuverse/miniapp/react/ui` the SDS-styled
 * components.
 */
export { MiniappError, type HostInfo } from './transport';
export { App, type AppEvent, type ReadyOptions } from './sdk/app';
export { Haptic, type HapticStyle } from './sdk/haptic';
export { Link, type LinkOptions } from './sdk/link';
export { CampusMap } from './sdk/campus-map';
export { Miniapp } from './sdk/miniapp';
export { Share, type ShareOptions } from './sdk/share';
export { Analytics } from './sdk/analytics';
export { Shell } from './sdk/shell';
export { Backend, type CallOptions } from './sdk/backend';
export { Ads, type ShowRewardedOptions } from './sdk/ads';
export { Leaderboard } from './sdk/leaderboard';
export { Viewport } from './sdk/viewport';
export type { Method } from './protocol/methods';
export type { RewardDecline, RewardOutcome } from './protocol/ads';
export type { ShellConfig, ShellPatch } from './protocol/shell';
export type { Chrome, Insets } from './protocol/viewport';
