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

- [Cancel](interfaces/Cancel.md)
- [GameHostEvents](interfaces/GameHostEvents.md)
- [GameInit](interfaces/GameInit.md)
- [GameOver](interfaces/GameOver.md)
- [GameRect](interfaces/GameRect.md)
- [HostBootstrapOptions](interfaces/HostBootstrapOptions.md)
- [HostEvents](interfaces/HostEvents.md)
- [HostGlobal](interfaces/HostGlobal.md)
- [PageGrants](interfaces/PageGrants.md)
- [ProtocolError](interfaces/ProtocolError.md)
- [Request](interfaces/Request.md)

## Type Aliases

### Capability

> **Capability** = *typeof* [`CAPABILITIES`](#capabilities)\[`number`\]

***

### CapabilityState

> **CapabilityState** = `"granted"` \| `"not_declared"` \| `"unsupported"`

What the host says about one capability.
- `granted`: the manifest declares it and this host serves it.
- `not_declared`: the manifest does not declare it.
- `unsupported`: the manifest declares it and this host cannot serve it.

***

### ErrorCode

> **ErrorCode** = `"unsupported"` \| `"not_declared"` \| `"not_ready"` \| `"invalid_params"` \| `"timeout"` \| `"cancelled"` \| `"busy"` \| `"rate_limited"` \| `"backend"` \| `"internal"`

Why a call did not succeed.
- `unsupported`: this host cannot serve it, or no host is there.
- `not_declared`: the page's manifest does not declare what it needs.
- `not_ready`: the page called before the host was ready for it.
- `invalid_params`: the params failed the method's guard.
- `timeout`: no answer came in time.
- `cancelled`: the page cancelled the request.
- `busy`: the host is serving another call of this kind.
- `rate_limited`: the page called too often.
- `backend`: the page's backend refused or failed. `data.code` says why.
- `internal`: the host failed, whatever the page did.

***

### EventMessage

> **EventMessage** = `{ [E in HostEvent]: { data: HostEvents[E]; event: E } }`\[[`HostEvent`](#hostevent)\]

The miniapp ↔ app contract, and nothing else: no DOM at import time, no
React, no dependencies. The app imports it for the parser and the scripts it
injects, skkuverse-server for the manifest parser, and the SDK for the types.

The methods are in `methods.ts`, the messages around them in `messages.ts`,
the shell manifest in `shell.ts`, capabilities in `capability.ts`, safe areas
in `viewport.ts`, and the injected `window.skkuverse` in `host.ts`.

***

### GameEventMessage

> **GameEventMessage** = `{ [E in GameHostEvent]: { data: GameHostEvents[E]; event: E } }`\[[`GameHostEvent`](#gamehostevent)\]

The miniapp ↔ app contract, and nothing else: no DOM at import time, no
React, no dependencies. The app imports it for the parser and the scripts it
injects, skkuverse-server for the manifest parser, and the SDK for the types.

The methods are in `methods.ts`, the messages around them in `messages.ts`,
the shell manifest in `shell.ts`, capabilities in `capability.ts`, safe areas
in `viewport.ts`, and the injected `window.skkuverse` in `host.ts`.

***

### GameHostEvent

> **GameHostEvent** = keyof [`GameHostEvents`](interfaces/GameHostEvents.md)

The miniapp ↔ app contract, and nothing else: no DOM at import time, no
React, no dependencies. The app imports it for the parser and the scripts it
injects, skkuverse-server for the manifest parser, and the SDK for the types.

The methods are in `methods.ts`, the messages around them in `messages.ts`,
the shell manifest in `shell.ts`, capabilities in `capability.ts`, safe areas
in `viewport.ts`, and the injected `window.skkuverse` in `host.ts`.

***

### GamePhase

> **GamePhase** = `"ready"` \| `"running"` \| `"paused"` \| `"crashed"`

Where a game run is. `crashed` waits for the host: a restart or a reset.

***

### GameStats

> **GameStats** = `Readonly`\<`Record`\<`string`, `number`\>\>

A small map of finite numbers under plain keys, in the game's own vocabulary.

***

### Grant

> **Grant** = [`Capability`](#capability) \| `"game"`

What unlocks a method: a capability the page's manifest declares, or the
`game` presentation, which implies the game lifecycle.

***

### HostEvent

> **HostEvent** = keyof [`HostEvents`](interfaces/HostEvents.md)

The miniapp ↔ app contract, and nothing else: no DOM at import time, no
React, no dependencies. The app imports it for the parser and the scripts it
injects, skkuverse-server for the manifest parser, and the SDK for the types.

The methods are in `methods.ts`, the messages around them in `messages.ts`,
the shell manifest in `shell.ts`, capabilities in `capability.ts`, safe areas
in `viewport.ts`, and the injected `window.skkuverse` in `host.ts`.

***

### HostMessage

> **HostMessage** = [`Response`](#response) \| [`EventMessage`](#eventmessage)

The miniapp ↔ app contract, and nothing else: no DOM at import time, no
React, no dependencies. The app imports it for the parser and the scripts it
injects, skkuverse-server for the manifest parser, and the SDK for the types.

The methods are in `methods.ts`, the messages around them in `messages.ts`,
the shell manifest in `shell.ts`, capabilities in `capability.ts`, safe areas
in `viewport.ts`, and the injected `window.skkuverse` in `host.ts`.

***

### MethodEntry

> **MethodEntry** = *typeof* [`METHODS`](#methods)\[`number`\]

***

### Notification

> **Notification** = `{ [M in NotifyMethod]: { id?: undefined; method: M; params: NotifyParams[M] } }`\[[`NotifyMethod`](#notifymethod)\]

The miniapp ↔ app contract, and nothing else: no DOM at import time, no
React, no dependencies. The app imports it for the parser and the scripts it
injects, skkuverse-server for the manifest parser, and the SDK for the types.

The methods are in `methods.ts`, the messages around them in `messages.ts`,
the shell manifest in `shell.ts`, capabilities in `capability.ts`, safe areas
in `viewport.ts`, and the injected `window.skkuverse` in `host.ts`.

***

### NotifyMethod

> **NotifyMethod** = `Extract`\<[`MethodEntry`](#methodentry), \{ `kind`: `"notify"`; \}\>\[`"name"`\]

***

### NotifyParams

> **NotifyParams** = `{ [M in NotifyMethod]: ParamsOf<M> }`

The params each notification carries, keyed by method.

***

### PageMessage

> **PageMessage** = [`Notification`](#notification) \| [`Request`](interfaces/Request.md) \| [`Cancel`](interfaces/Cancel.md)

The miniapp ↔ app contract, and nothing else: no DOM at import time, no
React, no dependencies. The app imports it for the parser and the scripts it
injects, skkuverse-server for the manifest parser, and the SDK for the types.

The methods are in `methods.ts`, the messages around them in `messages.ts`,
the shell manifest in `shell.ts`, capabilities in `capability.ts`, safe areas
in `viewport.ts`, and the injected `window.skkuverse` in `host.ts`.

***

### Presentation

> **Presentation** = `"shell"` \| `"game"`

How the host hosts a page: in the app's shell, or on the game screen.

***

### RequestMethod

> **RequestMethod** = `Extract`\<[`MethodEntry`](#methodentry), \{ `kind`: `"request"`; \}\>\[`"name"`\]

***

### RequestParams

> **RequestParams** = `{ [M in RequestMethod]: ParamsOf<M> }`

The params each request carries, keyed by method.

***

### Response

> **Response** = \{ `id`: `string`; `ok`: `true`; `result`: `unknown`; \} \| \{ `error`: [`ProtocolError`](interfaces/ProtocolError.md); `id`: `string`; `ok`: `false`; \}

The miniapp ↔ app contract, and nothing else: no DOM at import time, no
React, no dependencies. The app imports it for the parser and the scripts it
injects, skkuverse-server for the manifest parser, and the SDK for the types.

The methods are in `methods.ts`, the messages around them in `messages.ts`,
the shell manifest in `shell.ts`, capabilities in `capability.ts`, safe areas
in `viewport.ts`, and the injected `window.skkuverse` in `host.ts`.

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

### CAPABILITIES

> `const` **CAPABILITIES**: readonly \[`"haptic"`, `"link"`, `"map"`, `"miniapp"`, `"share"`, `"analytics"`, `"shell"`, `"backend"`, `"ads.rewarded"`\]

What a page may ask the host for. The host grants a capability only when the
registry's copy of the manifest declares it, so a page cannot grant itself
one. The game lifecycle is not here: `presentation: "game"` implies it.

***

### DEFAULT\_SHELL

> `const` **DEFAULT\_SHELL**: `Readonly`\<[`ShellConfig`](../interfaces/ShellConfig.md)\>

***

### FUNCTION\_NAME\_PATTERN

> `const` **FUNCTION\_NAME\_PATTERN**: `RegExp`

A callable name the manifest lists and a page passes to `backend.call`. It has
no hyphen or underscore: either would break `callableName`'s mapping.

***

### GAME\_EVENTS

> `const` **GAME\_EVENTS**: readonly [`GameHostEvent`](#gamehostevent)[]

Every event the host sends a game page.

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

> `const` **METHODS**: readonly \[\{ `grant`: `"haptic"`; `guard`: (`p`) => \{ `style`: [`HapticStyle`](../README.md#hapticstyle); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"haptic.impact"`; \}, \{ `grant`: `"link"`; `guard`: (`p`) => \{ `appUrl?`: `string`; `url`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"link.open"`; \}, \{ `grant`: `"map"`; `guard`: (`p`) => \{ `place`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"map.openPlace"`; \}, \{ `grant`: `"miniapp"`; `guard`: (`p`) => \{ `target`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"miniapp.open"`; \}, \{ `grant`: `"share"`; `guard`: (`p`) => \{ `text?`: `string`; `url`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"share.open"`; \}, \{ `grant`: `"analytics"`; `guard`: (`p`) => \{ `event`: `string`; `params?`: `Record`\<`string`, `unknown`\>; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"analytics.track"`; \}, \{ `grant`: `"shell"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.ready"`; \}, \{ `grant`: `"shell"`; `guard`: (`p`) => `Partial`\<`Pick`\<[`ShellConfig`](../interfaces/ShellConfig.md), `"header"` \| `"statusBar"` \| `"background"`\>\> \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"shell.set"`; \}, \{ `grant`: `"backend"`; `guard`: (`p`) => \{ `data?`: `unknown`; `fn`: `string`; \} \| `null`; `kind`: `"request"`; `maxParamsBytes`: `16384`; `name`: `"backend.call"`; `timeoutMs`: `75000`; \}, \{ `grant`: `"ads.rewarded"`; `guard`: (`p`) => \{ `placement`: `string`; \} \| `null`; `kind`: `"request"`; `maxParamsBytes`: `2048`; `name`: `"ads.showRewarded"`; `timeoutMs`: `120000`; \}, \{ `grant`: `"game"`; `guard`: (`p`) => `object`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.ready"`; \}, \{ `grant`: `"game"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.start"`; \}, \{ `grant`: `"game"`; `guard`: (`p`) => \{ `phase`: [`GamePhase`](#gamephase); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.phase"`; \}, \{ `grant`: `"game"`; `guard`: (`p`) => \{ `rect`: [`GameRect`](interfaces/GameRect.md); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.layout"`; \}, \{ `grant`: `"game"`; `guard`: (`p`) => [`GameOver`](interfaces/GameOver.md) \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.over"`; \}\]

Every method a page may send. One entry says what unlocks the method, how
the page sends it, what it may carry and how long a request waits. The host
grants from this table, `parseMessage` validates from it, the SDK's types come
from it, and the docs list it, so none of them can disagree about a method.

***

### ZERO\_INSETS

> `const` **ZERO\_INSETS**: `Readonly`\<[`Insets`](../interfaces/Insets.md)\>

***

### ZERO\_VIEWPORT

> `const` **ZERO\_VIEWPORT**: `Readonly`\<[`Viewport`](../interfaces/Viewport.md)\>

## Functions

- [callableName](functions/callableName.md)
- [findMethod](functions/findMethod.md)
- [grantState](functions/grantState.md)
- [hostBootstrapScript](functions/hostBootstrapScript.md)
- [hostDeliverScript](functions/hostDeliverScript.md)
- [isViewport](functions/isViewport.md)
- [mergeShell](functions/mergeShell.md)
- [parseGameEvent](functions/parseGameEvent.md)
- [parseMessage](functions/parseMessage.md)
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

### ShellConfig

Re-exports [ShellConfig](../interfaces/ShellConfig.md)

***

### ShellPatch

Re-exports [ShellPatch](../README.md#shellpatch)

***

### Viewport

Re-exports [Viewport](../interfaces/Viewport.md)
