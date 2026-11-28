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

- [CallableError](classes/CallableError.md)
- [GameContractError](classes/GameContractError.md)

## Interfaces

- [BoundFixtures](interfaces/BoundFixtures.md)
- [ContractViolation](interfaces/ContractViolation.md)
- [FakeAds](interfaces/FakeAds.md)
- [FakeHost](interfaces/FakeHost.md)
- [FakeHostOptions](interfaces/FakeHostOptions.md)
- [HostPreset](interfaces/HostPreset.md)
- [HostPresetEntry](interfaces/HostPresetEntry.md)

## Type Aliases

### CallableStub

> **CallableStub** = (`data`) => `unknown`

What a callable receives, the `data` of the `backend.call`, and returns, which the page gets as the result. It may
be async. Throw a `CallableError` to fail the way a callable that throws does.

#### Parameters

##### data

`unknown`

#### Returns

`unknown`

***

### ContractEntry

> **ContractEntry** = \{ `from`: `"page"`; `message`: [`PageMessage`](../protocol/README.md#pagemessage) \| `null`; `raw`: `string`; \} \| \{ `data`: `unknown`; `event`: `string`; `from`: `"host"`; \}

One message in either direction, in the order they happened. The host's answer
to a request is logged as the event `response`, with the response as its data.

***

### ContractRule

> **ContractRule** = `"every-message-parses"`

The protocol contract every game page keeps, by name. A game speaks no protocol of its own, so it is held to the
one every page keeps:

- `every-message-parses`: each message the page posts parses as one the app accepts, a notification or request of a method in the registry whose params its guard keeps, or a cancellation.

***

### FailureMode

> **FailureMode** = [`ErrorCode`](../protocol/README.md#errorcode) \| `"dropped"` \| \{ `slowMs`: `number`; \} \| \{ `lateMs`: `number`; \}

What a host does to one request method, keyed by method name. It changes only
the method it names. The host acks every request it accepts, before anything else it does to it.

- An `ErrorCode`: answers at once with that error. `unsupported`, `not_declared`, `invalid_params`, `busy` and
  `rate_limited` are refusals, which the host says instead of starting the work, so they carry no ack.
  `ads.showRewarded` paces ads with the decline reason `rate_limited`, so naming it there with that code throws.
- `'timeout'`: acks, then never answers, so the page's own timeout fires, counted from the ack. `ads.showRewarded` has
  none, so a page waits on it until its `signal` aborts.
- `'dropped'`: never takes the request, so it sends no ack and no answer, and the page's ack window ends.
- `{ slowMs }`: acks, then answers after that many milliseconds, or never for `Infinity`. The answer is what the
  request's handler gives (`backend` and `ads` on `createFakeHost`), `null` for `backend.call` with none, and a
  decline for `ads.showRewarded` with none. An ad starts showing after the delay, so a cancel before then drops it.
- `{ lateMs }`: takes the request that many milliseconds after it arrives, as a host whose queue is busy does, and
  then acks and answers as it would at once. A request the page cancelled before then is dropped untouched.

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

> `readonly` **code**: `` "The request rejects at once with a `MiniappError` whose `code` is the mode. The host acks it first, except for a refusal (`unsupported`, `not_declared`, `invalid_params`, `busy` and `rate_limited`). `timeout` is the exception, below. `ads.showRewarded` paces ads with a `rate_limited` decline and never the error code, so naming it there throws." `` = `` 'The request rejects at once with a `MiniappError` whose `code` is the mode. The host acks it first, except for a refusal (`unsupported`, `not_declared`, `invalid_params`, `busy` and `rate_limited`). `timeout` is the exception, below. `ads.showRewarded` paces ads with a `rate_limited` decline and never the error code, so naming it there throws.' ``

##### dropped

> `readonly` **dropped**: `` "The host never takes the request: no ack and no answer. It rejects with `internal` after `ACK_TIMEOUT_MS`, whatever its own `timeoutMs`." `` = `` 'The host never takes the request: no ack and no answer. It rejects with `internal` after `ACK_TIMEOUT_MS`, whatever its own `timeoutMs`.' ``

##### lateMs

> `readonly` **lateMs**: `"The host takes the request after the given milliseconds: no ack until then. If the page gave up first and cancelled, the host drops the request and does nothing for it."` = `'The host takes the request after the given milliseconds: no ack until then. If the page gave up first and cancelled, the host drops the request and does nothing for it.'`

##### slowMs

> `readonly` **slowMs**: `` "The host acks the request, then answers after the given milliseconds with the request's handler result, which is `null` for `backend.call` with no `backend` option and a decline for `ads.showRewarded` with no script. An ad starts showing after the delay, so a cancel before then drops it." `` = `` "The host acks the request, then answers after the given milliseconds with the request's handler result, which is `null` for `backend.call` with no `backend` option and a decline for `ads.showRewarded` with no script. An ad starts showing after the delay, so a cancel before then drops it." ``

##### timeout

> `readonly` **timeout**: `` "The host acks the request and never answers, so it rejects with `timeout` after its own `timeoutMs`, the method's by default, counted from the ack. `ads.showRewarded` has no timeout, so its page waits until its `signal` aborts." `` = `` "The host acks the request and never answers, so it rejects with `timeout` after its own `timeoutMs`, the method's by default, counted from the ack. `ads.showRewarded` has no timeout, so its page waits until its `signal` aborts." ``

***

### HOST\_PRESETS

> `const` **HOST\_PRESETS**: `object`

The fixed presets. A preset presents the page as a game unless it says
otherwise, which changes only the bar the host draws. Pass
`presentation: 'shell'` beside a preset to test a page the app's shell hosts.

#### Type Declaration

##### granted

> `readonly` **granted**: `object`

###### granted.capabilities

> `readonly` **capabilities**: readonly \[`"haptic"`, `"link"`, `"map"`, `"miniapp"`, `"share"`, `"analytics"`, `"shell"`, `"backend"`, `"ads.rewarded"`, `"leaderboard"`\] = `CAPABILITIES`

###### granted.note

> `readonly` **note**: `"Presents the page as a game and declares every capability, on the iPhone viewport."` = `'Presents the page as a game and declares every capability, on the iPhone viewport.'`

###### granted.presentation

> `readonly` **presentation**: `"game"` = `'game'`

###### granted.viewport

> `readonly` **viewport**: [`Viewport`](../protocol/interfaces/Viewport.md) = `IPHONE_VIEWPORT`

##### late-host

> `readonly` **late-host**: `object`

###### late-host.capabilities

> `readonly` **capabilities**: readonly \[`"haptic"`, `"link"`, `"map"`, `"miniapp"`, `"share"`, `"analytics"`, `"shell"`, `"backend"`, `"ads.rewarded"`, `"leaderboard"`\] = `CAPABILITIES`

###### late-host.hostDelayMs

> `readonly` **hostDelayMs**: `15000` = `LATE_HOST_MS`

###### late-host.note

> `readonly` **note**: `` "The host appears 15000 ms after `install()`, later than `App.ready()` waits before it rejects with `unsupported`." ``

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
