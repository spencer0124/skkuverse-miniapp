---
title: "@skkuverse/miniapp/protocol"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# @skkuverse/miniapp/protocol

## Interfaces

- [Ack](interfaces/Ack.md)
- [Cancel](interfaces/Cancel.md)
- [HostBootstrapOptions](interfaces/HostBootstrapOptions.md)
- [HostGlobal](interfaces/HostGlobal.md)
- [PageGrants](interfaces/PageGrants.md)
- [PageHostEvents](interfaces/PageHostEvents.md)
- [ProtocolError](interfaces/ProtocolError.md)
- [Request](interfaces/Request.md)
- [Viewport](interfaces/Viewport.md)

## Type Aliases

### Capability

> **Capability** = *typeof* [`CAPABILITIES`](#capabilities)\[`number`\]

***

### CapabilityMap

> **CapabilityMap** = `Readonly`\<`Partial`\<`Record`\<[`Capability`](#capability), [`CapabilityState`](#capabilitystate)\>\>\>

What the host injects: the state of each capability it knows. A key it leaves
out reads as `unsupported`, so a host older than the SDK is still a host.

***

### CapabilityState

> **CapabilityState** = `"granted"` \| `"not_declared"` \| `"unsupported"`

What the host says about one capability.
- `granted`: the manifest declares it and this host serves it.
- `not_declared`: the manifest does not declare it.
- `unsupported`: the manifest declares it and this host cannot serve it, or the
  host's map does not name it. The usual cause is a host older than this SDK,
  which has never heard of a newer capability.

***

### ErrorCode

> **ErrorCode** = `"unsupported"` \| `"not_declared"` \| `"not_ready"` \| `"invalid_params"` \| `"timeout"` \| `"cancelled"` \| `"busy"` \| `"rate_limited"` \| `"backend"` \| `"internal"`

Why a call did not succeed.
- `unsupported`: this host cannot serve it, or no host is there.
- `not_declared`: the page's manifest does not declare what it needs.
- `not_ready`: the page called before the host was ready for it.
- `invalid_params`: the params failed the method's guard.
- `timeout`: the host acked the request and no answer came in time.
- `cancelled`: the page cancelled the request.
- `busy`: the host is serving another call of this kind.
- `rate_limited`: the page called too often.
- `backend`: the page's backend refused or failed. `data.code` says why.
- `internal`: the host failed, whatever the page did, or never acked the request.

***

### EventMessage

> **EventMessage** = `{ [E in HostEvent]: { data: HostEvents[E]; event: E } }`\[[`HostEvent`](#hostevent)\]

***

### Grant

> **Grant** = [`Capability`](#capability) \| `"every-page"`

What unlocks a method: a capability the page's manifest declares, or
`every-page`, which no manifest has to declare because the host serves it
to any page it hosts. The presentation grants nothing: it only picks the
host's bar.
WHY: a page cannot detect `every-page`, because the host's map has no key for it. Protocol 3 therefore closes the
set: a host that speaks protocol 3 serves every `every-page` method. A later method that every page may use takes
a capability key of its own, which a page reads from the host's map, and `test/methods.test.ts` pins the set.

***

### HostEvent

> **HostEvent** = keyof [`HostEvents`](#hostevents)

The miniapp ↔ app contract, and nothing else: no DOM at import time, no
React, no dependencies. The app imports it for the parser and the scripts it
injects, skkuverse-server for the manifest parser, and the SDK for the types.

The methods are in `methods.ts`, the messages around them in `messages.ts`
and `events.ts`, the shell manifest in `shell.ts`, capabilities in
`capability.ts`, safe areas in `viewport.ts`, and the injected
`window.skkuverse` in `host.ts`.

***

### HostEvents

> **HostEvents** = [`PageHostEvents`](interfaces/PageHostEvents.md)

Events the app sends, keyed by name, valued by data.

***

### HostMessage

> **HostMessage** = [`Ack`](interfaces/Ack.md) \| [`Response`](#response) \| [`EventMessage`](#eventmessage)

***

### MethodEntry

> **MethodEntry** = *typeof* [`METHODS`](#methods)\[`number`\]

***

### Notification

> **Notification** = `{ [M in NotifyMethod]: { id?: undefined; method: M; params: NotifyParams[M] } }`\[[`NotifyMethod`](#notifymethod)\]

***

### NotifyMethod

> **NotifyMethod** = `Extract`\<[`MethodEntry`](#methodentry), \{ `kind`: `"notify"`; \}\>\[`"name"`\]

***

### NotifyParams

> **NotifyParams** = `{ [M in NotifyMethod]: ParamsOf<M> }`

The params each notification carries, keyed by method.

***

### PageHostEvent

> **PageHostEvent** = keyof [`PageHostEvents`](interfaces/PageHostEvents.md)

The miniapp ↔ app contract, and nothing else: no DOM at import time, no
React, no dependencies. The app imports it for the parser and the scripts it
injects, skkuverse-server for the manifest parser, and the SDK for the types.

The methods are in `methods.ts`, the messages around them in `messages.ts`
and `events.ts`, the shell manifest in `shell.ts`, capabilities in
`capability.ts`, safe areas in `viewport.ts`, and the injected
`window.skkuverse` in `host.ts`.

***

### PageMessage

> **PageMessage** = [`Notification`](#notification) \| [`Request`](interfaces/Request.md) \| [`Cancel`](interfaces/Cancel.md)

***

### Presentation

> **Presentation** = `"shell"` \| `"game"`

Which bar the host draws over a page: the shell's full bar, or a game's transparent bar with only the close button.

***

### RequestMethod

> **RequestMethod** = `Extract`\<[`MethodEntry`](#methodentry), \{ `kind`: `"request"`; \}\>\[`"name"`\]

***

### RequestParams

> **RequestParams** = `{ [M in RequestMethod]: ParamsOf<M> }`

The params each request carries, keyed by method.

***

### RequestResults

> **RequestResults** = `{ [M in RequestMethod]: ResultOf[M] }`

The `result` of each request's successful response, keyed by method.

***

### Response

> **Response** = \{ `id`: `string`; `ok`: `true`; `result`: `unknown`; \} \| \{ `error`: [`ProtocolError`](interfaces/ProtocolError.md); `id`: `string`; `ok`: `false`; \}

***

### ShellBar

> **ShellBar** = `"top"` \| `"bottom"` \| `"none"`

The shell a miniapp asks the app to draw around it.

A miniapp declares it in `public/skkuverse.json`, served from its own
origin. skkuverse-server fetches that file for first-party miniapps and
merges it into the registry's `GET /miniapps/:id`, so the app knows the shell
before it creates the WebView and the first frame is already right.
`shell.set` changes the parts that may change mid-session.

Parsing is tolerant everywhere: an unknown key or a bad value is dropped and
the default takes its place. A miniapp with a broken manifest still opens.

***

### ShellHeader

> **ShellHeader** = `"opaque"` \| `"overlay"`

***

### ShellStatusBar

> **ShellStatusBar** = `"dark"` \| `"light"`

## Variables

### ACK\_TIMEOUT\_MS

> `const` **ACK\_TIMEOUT\_MS**: `2000` = `2_000`

How long a page waits for the app to ack a request before it gives up on it.
EVIDENCE: `@webview-bridge/web` 1.9.0, the bridge under Apps in Toss's web SDK, defaults its call timeout to 2 s
(`linkBridge`, `timeout: 2e3`) and ends it when native emits `nativeCallAck`. Apps in Toss itself passes `timeout: 0`,
so the figure is that library's default and not one measured here. The bridge round trip is local.

***

### CAPABILITIES

> `const` **CAPABILITIES**: readonly \[`"haptic"`, `"link"`, `"map"`, `"miniapp"`, `"share"`, `"analytics"`, `"shell"`, `"backend"`, `"ads.rewarded"`, `"leaderboard"`\]

What a page may ask the host for. The host grants a capability only when the
registry's copy of the manifest declares it, so a page cannot grant itself
one. `presentation` is not here: it grants nothing.

***

### DEFAULT\_SHELL

> `const` **DEFAULT\_SHELL**: `Readonly`\<[`ShellConfig`](../interfaces/ShellConfig.md)\>

***

### FUNCTION\_NAME\_PATTERN

> `const` **FUNCTION\_NAME\_PATTERN**: `RegExp`

A callable name the manifest lists and a page passes to `backend.call`. It has
no hyphen or underscore: either would break `callableName`'s mapping.

***

### ID\_PATTERN

> `const` **ID\_PATTERN**: `RegExp`

The shape of a miniapp id. The server registry enforces the same pattern.

***

### MAX\_PARAMS\_BYTES

> `const` **MAX\_PARAMS\_BYTES**: `number`

The largest params any method accepts, which bounds a message before it is parsed.

***

### MESSAGE\_EVENT

> `const` **MESSAGE\_EVENT**: `"skkuverse:message"` = `'skkuverse:message'`

The DOM event the host's `receive` dispatches on `window`, with the message as `detail`.

***

### METHODS

> `const` **METHODS**: readonly \[\{ `grant`: `"haptic"`; `guard`: (`p`) => \{ `style`: [`HapticStyle`](../README.md#hapticstyle); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"haptic.impact"`; \}, \{ `grant`: `"link"`; `guard`: (`p`) => \{ `appUrl?`: `string`; `url`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"link.open"`; \}, \{ `grant`: `"map"`; `guard`: (`p`) => \{ `place`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"map.openPlace"`; \}, \{ `grant`: `"miniapp"`; `guard`: (`p`) => \{ `target`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"miniapp.open"`; \}, \{ `grant`: `"share"`; `guard`: (`p`) => \{ `text?`: `string`; `url`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"share.open"`; \}, \{ `grant`: `"analytics"`; `guard`: (`p`) => \{ `event`: `string`; `params?`: `Record`\<`string`, `unknown`\>; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"analytics.track"`; \}, \{ `grant`: `"every-page"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.ready"`; \}, \{ `grant`: `"every-page"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.close"`; \}, \{ `grant`: `"every-page"`; `guard`: (`p`) => \{ `enabled`: `boolean`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.interceptBack"`; \}, \{ `grant`: `"shell"`; `guard`: (`p`) => `Partial`\<`Pick`\<[`ShellConfig`](../interfaces/ShellConfig.md), `"header"` \| `"statusBar"` \| `"background"`\>\> \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"shell.set"`; \}, \{ `grant`: `"backend"`; `guard`: (`p`) => \{ `data?`: `unknown`; `fn`: `string`; \} \| `null`; `kind`: `"request"`; `maxParamsBytes`: `16384`; `name`: `"backend.call"`; `timeoutMs`: `75000`; \}, \{ `grant`: `"ads.rewarded"`; `guard`: (`p`) => \{ `placement`: `string`; \} \| `null`; `kind`: `"request"`; `maxParamsBytes`: `2048`; `name`: `"ads.showRewarded"`; `timeoutMs`: `null`; \}, \{ `grant`: `"leaderboard"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"leaderboard.open"`; \}\]

Every method a page may send. One entry says what unlocks the method, how
the page sends it, what it may carry and how long a request waits. The host
grants from this table, `parseMessage` validates from it, the SDK's types come
from it, and the docs list it, so none of them can disagree about a method.

***

### PLACEMENT\_PATTERN

> `const` **PLACEMENT\_PATTERN**: `RegExp`

The name a page gives one place it offers a rewarded ad, such as `revive`. The host maps a placement to an ad unit
it holds for the miniapp, and a placement it has no unit for answers `unavailable`.
WHY: the manifest does not declare placements. The ad units and what they reward are the owner's revenue
configuration, held outside this repository like the rest of a miniapp's registry entry, and a list in the manifest
would be a second copy that drifts from it. A placement is a label, never an ad unit id, so a page holds nothing
that a test or a production host must tell apart.

***

### REWARD\_DECLINES

> `const` **REWARD\_DECLINES**: readonly \[`"dismissed"`, `"no_fill"`, `"rate_limited"`, `"unavailable"`\]

Why no reward was granted, for an outcome that is not an error.
- `dismissed`: the player closed the ad before it earned the reward.
- `no_fill`: no ad was ready to show.
- `rate_limited`: another ad is refused now: the host's own pacing, or the SDK, because an ad is already waiting.
  Pacing is only ever this decline, never the `rate_limited` error code.
- `unavailable`: this host cannot show the placement's ad, or has no unit for it.

***

### ZERO\_INSETS

> `const` **ZERO\_INSETS**: `Readonly`\<[`Insets`](../interfaces/Insets.md)\>

***

### ZERO\_VIEWPORT

> `const` **ZERO\_VIEWPORT**: `Readonly`\<[`Viewport`](interfaces/Viewport.md)\>

## Functions

- [callableName](functions/callableName.md)
- [capabilityState](functions/capabilityState.md)
- [findMethod](functions/findMethod.md)
- [grantState](functions/grantState.md)
- [hostBootstrapScript](functions/hostBootstrapScript.md)
- [hostDeliverScript](functions/hostDeliverScript.md)
- [isViewport](functions/isViewport.md)
- [mergeShell](functions/mergeShell.md)
- [parseMessage](functions/parseMessage.md)
- [parseRewardOutcome](functions/parseRewardOutcome.md)
- [parseShellFields](functions/parseShellFields.md)
- [parseShellPatch](functions/parseShellPatch.md)
- [resolveCapabilities](functions/resolveCapabilities.md)
- [sameViewport](functions/sameViewport.md)
- [viewportCssVars](functions/viewportCssVars.md)

## References

### Chrome

Re-exports [Chrome](../README.md#chrome)

***

### HapticStyle

Re-exports [HapticStyle](../README.md#hapticstyle)

***

### Insets

Re-exports [Insets](../interfaces/Insets.md)

***

### Method

Re-exports [Method](../README.md#method)

***

### RewardDecline

Re-exports [RewardDecline](../README.md#rewarddecline)

***

### RewardOutcome

Re-exports [RewardOutcome](../README.md#rewardoutcome)

***

### ShellConfig

Re-exports [ShellConfig](../interfaces/ShellConfig.md)

***

### ShellPatch

Re-exports [ShellPatch](../README.md#shellpatch)
