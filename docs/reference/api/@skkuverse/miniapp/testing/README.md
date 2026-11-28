---
title: "@skkuverse/miniapp/testing"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# @skkuverse/miniapp/testing

## Classes

- [GameContractError](classes/GameContractError.md)

## Interfaces

- [BoundFixtures](interfaces/BoundFixtures.md)
- [ContractViolation](interfaces/ContractViolation.md)
- [FakeHost](interfaces/FakeHost.md)
- [FakeHostOptions](interfaces/FakeHostOptions.md)
- [HostPreset](interfaces/HostPreset.md)
- [HostPresetEntry](interfaces/HostPresetEntry.md)

## Type Aliases

### ContractEntry

> **ContractEntry** = \{ `from`: `"page"`; `message`: [`PageMessage`](../protocol/README.md#pagemessage) \| `null`; `raw`: `string`; \} \| \{ `data`: `unknown`; `event`: `string`; `from`: `"host"`; \}

One message in either direction, in the order they happened. The host's answer
to a request is logged as the event `response`, with the response as its data.

***

### ContractRule

> **ContractRule** = `"every-message-parses"` \| `"first-message-ready"` \| `"no-start-before-init"` \| `"start-before-over"` \| `"one-over-per-run"`

The protocol contract every game page keeps, by name:

- `every-message-parses`: each message parses as an `app.*` or `game.*` notification or `haptic.impact`.
- `first-message-ready`: the first message that is not an `app.*` one is `game.ready`.
- `no-start-before-init`: no `game.start` before the host sent `game.init`.
- `start-before-over`: every `game.over` belongs to a run that `game.start` began.
- `one-over-per-run`: at most one `game.over` per run.

***

### FailureMode

> **FailureMode** = [`ErrorCode`](../protocol/README.md#errorcode) \| \{ `slowMs`: `number`; \}

What a host does to one request method, keyed by method name. It changes only
the method it names.

- An `ErrorCode`: answers at once with that error.
- `'timeout'`: never answers, so the page's own timeout fires.
- `{ slowMs }`: answers `null` after that many milliseconds, or never for `Infinity`.

***

### FailureModes

> **FailureModes** = `Readonly`\<`Record`\<`string`, [`FailureMode`](#failuremode)\>\>

***

### HostPresetName

> **HostPresetName** = keyof *typeof* [`HOST_PRESETS`](#host_presets)

## Variables

### BOUND\_FIXTURES

> `const` **BOUND\_FIXTURES**: [`BoundFixtures`](interfaces/BoundFixtures.md) = `bounds`

***

### FAILURE\_MODE\_NOTES

> `const` **FAILURE\_MODE\_NOTES**: `object`

What a page sees for each failure mode, one line each.

#### Type Declaration

##### code

> `readonly` **code**: `` "The request rejects at once with a `MiniappError` whose `code` is the mode. `timeout` is the exception, below." `` = `` 'The request rejects at once with a `MiniappError` whose `code` is the mode. `timeout` is the exception, below.' ``

##### slowMs

> `readonly` **slowMs**: `` "The host answers with a `null` result after the given milliseconds." `` = `` 'The host answers with a `null` result after the given milliseconds.' ``

##### timeout

> `readonly` **timeout**: `` "The host never answers, so the request rejects with `timeout` after its own `timeoutMs`, the method's by default." `` = `` "The host never answers, so the request rejects with `timeout` after its own `timeoutMs`, the method's by default." ``

***

### HOST\_PRESETS

> `const` **HOST\_PRESETS**: `object`

The fixed presets. A preset presents the page as a game unless it says
otherwise, and the host serves the game methods to a game alone. Pass
`presentation: 'shell'` beside a preset to test a page the app's shell hosts.

#### Type Declaration

##### granted

> `readonly` **granted**: `object`

###### granted.capabilities

> `readonly` **capabilities**: readonly \[`"haptic"`, `"link"`, `"map"`, `"miniapp"`, `"share"`, `"analytics"`, `"shell"`, `"backend"`, `"ads.rewarded"`\] = `CAPABILITIES`

###### granted.note

> `readonly` **note**: `"Presents the page as a game and declares every capability, on the iPhone viewport."` = `'Presents the page as a game and declares every capability, on the iPhone viewport.'`

###### granted.presentation

> `readonly` **presentation**: `"game"` = `'game'`

###### granted.viewport

> `readonly` **viewport**: [`Viewport`](../protocol/interfaces/Viewport.md) = `IPHONE_VIEWPORT`

##### late-host

> `readonly` **late-host**: `object`

###### late-host.capabilities

> `readonly` **capabilities**: readonly \[`"haptic"`, `"link"`, `"map"`, `"miniapp"`, `"share"`, `"analytics"`, `"shell"`, `"backend"`, `"ads.rewarded"`\] = `CAPABILITIES`

###### late-host.hostDelayMs

> `readonly` **hostDelayMs**: `15000` = `LATE_HOST_MS`

###### late-host.note

> `readonly` **note**: `` "The host appears 15000 ms after `install()`, later than a game page waits before it calls `onNoHost`." ``

###### late-host.presentation

> `readonly` **presentation**: `"game"` = `'game'`

###### late-host.viewport

> `readonly` **viewport**: [`Viewport`](../protocol/interfaces/Viewport.md) = `IPHONE_VIEWPORT`

##### no-host

> `readonly` **no-host**: `object`

###### no-host.capabilities

> `readonly` **capabilities**: readonly \[\] = `[]`

###### no-host.hostDelayMs

> `readonly` **hostDelayMs**: `number` = `Infinity`

###### no-host.note

> `readonly` **note**: `` "No host ever appears: `install()` does nothing, as in a plain browser." `` = `` 'No host ever appears: `install()` does nothing, as in a plain browser.' ``

##### nothing-granted

> `readonly` **nothing-granted**: `object`

###### nothing-granted.capabilities

> `readonly` **capabilities**: readonly \[\] = `[]`

###### nothing-granted.note

> `readonly` **note**: `"The host is there and the page declares no capability, so every SDK call takes its fallback."` = `'The host is there and the page declares no capability, so every SDK call takes its fallback.'`

###### nothing-granted.presentation

> `readonly` **presentation**: `"shell"` = `'shell'`

###### nothing-granted.viewport

> `readonly` **viewport**: [`Viewport`](../protocol/interfaces/Viewport.md) = `IPHONE_VIEWPORT`

##### slow-init

> `readonly` **slow-init**: `object`

###### slow-init.capabilities

> `readonly` **capabilities**: readonly \[`"haptic"`, `"link"`, `"map"`, `"miniapp"`, `"share"`, `"analytics"`, `"shell"`, `"backend"`, `"ads.rewarded"`\] = `CAPABILITIES`

###### slow-init.initDelayMs

> `readonly` **initDelayMs**: `2000` = `SLOW_INIT_MS`

###### slow-init.note

> `readonly` **note**: `` "The host answers `game.ready` with `game.init` 2000 ms late." ``

###### slow-init.presentation

> `readonly` **presentation**: `"game"` = `'game'`

###### slow-init.viewport

> `readonly` **viewport**: [`Viewport`](../protocol/interfaces/Viewport.md) = `IPHONE_VIEWPORT`

***

### IPHONE\_VIEWPORT

> `const` **IPHONE\_VIEWPORT**: [`Viewport`](../protocol/interfaces/Viewport.md)

The iPhone overlay layout of the app's shell: 47 px of status bar plus a 44 px
header on top (inset 91 px), and a 34 px home indicator at the bottom. Measured
on the playground prototype, which draws the same overlay header.

## Functions

- [assertGameContract](functions/assertGameContract.md)
- [checkGameContract](functions/checkGameContract.md)
- [createFakeHost](functions/createFakeHost.md)
- [resolvePreset](functions/resolvePreset.md)
