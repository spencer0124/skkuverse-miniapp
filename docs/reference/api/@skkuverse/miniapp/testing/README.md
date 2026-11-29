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
- [FakeHost](interfaces/FakeHost.md)
- [FakeHostOptions](interfaces/FakeHostOptions.md)
- [FakeManifest](interfaces/FakeManifest.md)
- [HandlerContext](interfaces/HandlerContext.md)

## Type Aliases

### ContractEntry

> **ContractEntry** = \{ `from`: `"page"`; `message`: [`PageMessage`](../protocol/README.md#pagemessage) \| `null`; `raw`: `string`; \} \| \{ `data`: `unknown`; `event`: `string`; `from`: `"host"`; `raw`: `string`; \}

One message in either direction, in the order they happened, with the JSON that crossed. The host's answer to a
request is logged as the event `response`, with the response as its data.

***

### ContractRule

> **ContractRule** = `"every-message-parses"`

The protocol contract every game page keeps, by name. A game speaks no protocol of its own, so it is held to the
one every page keeps:

- `every-message-parses`: each message the page posts parses as one the app accepts, a notification or request of a method in the registry whose params its guard keeps, or a cancellation.

***

### FakeBackend

> **FakeBackend** = \{ `kind`: `"none"`; \} \| \{ `functions`: readonly `string`[]; `kind`: `"firebase"`; \} \| \{ `kind`: `"pages"`; \} \| \{ `kind`: `"http"`; `origins`: readonly `string`[]; \}

Where a page's server side lives, as the manifest says it.

***

### FakeFailure

> **FakeFailure** = [`ErrorCode`](../protocol/README.md#errorcode) \| `"dropped"` \| \{ `slowMs`: `number`; \} \| \{ `lateMs`: `number`; \}

What the host does to one request method, keyed by method name. It changes only the method it names. The host acks
every request it accepts, before anything else it does to it.

- An `ErrorCode`: answers at once with that error. `unsupported`, `not_declared`, `invalid_params`, `busy` and
  `rate_limited` are refusals, which the host says instead of starting the work, so they carry no ack.
  `ads.showRewarded` paces ads with the decline reason `rate_limited`, so naming it there with that code throws.
- `'timeout'`: acks, then never answers, so the page's own timeout fires, counted from the ack. `ads.showRewarded` has
  none, so a page waits on it until its `signal` aborts.
- `'dropped'`: never takes the request, so it sends no ack and no answer, and the page's ack window ends.
- `{ slowMs }`: acks, then answers after that many milliseconds, or never for `Infinity`. The answer is the
  request's handler result. An ad starts showing after the delay, so a cancel before then drops it.
- `{ lateMs }`: takes the request that many milliseconds after it arrives, as a host whose queue is busy does, and
  then acks and answers as it would at once. A request the page cancelled before then is dropped untouched.

***

### FakeFailures

> **FakeFailures** = `{ readonly [M in RequestMethod]?: FakeFailure }`

A failure for each request method it names. Only a request method can be named.

***

### FakeHandlers

> **FakeHandlers** = \{ readonly \[M in RequestMethod\]?: (params: RequestParams\[M\], context: HandlerContext) =\> RequestResults\[M\] \| Promise\<RequestResults\[M\]\> \}

How the host answers a request: it gets the request's params, as the method's guard rebuilt them, and returns the
response's `result`, which may be async. Throw a `CallableError` to fail a `backend.call` the way a callable that
throws does. Any other error is answered `internal`.

A request with no handler is answered `null` for `backend.call`, and `{ granted: false, reason: 'unavailable' }` for
`ads.showRewarded`: a host with no ad to show. `ads.showRewarded` runs when an ad starts showing, once for each one
the host takes, and not for one the page cancelled before then. Return `{ granted: true, rewardId }` with a new
`rewardId` for each grant.

## Variables

### BOUND\_FIXTURES

> `const` **BOUND\_FIXTURES**: [`BoundFixtures`](interfaces/BoundFixtures.md) = `bounds`

***

### FAILURE\_NOTES

> `const` **FAILURE\_NOTES**: `object`

What a page sees for each kind of failure, one line each.

#### Type Declaration

##### code

> `readonly` **code**: `` "The request rejects at once with a `MiniappError` whose `code` is the failure. The host acks it first, except for a refusal (`unsupported`, `not_declared`, `invalid_params`, `busy` and `rate_limited`). `timeout` is the exception, below. `ads.showRewarded` paces ads with a `rate_limited` decline and never the error code, so naming it there throws." `` = `` 'The request rejects at once with a `MiniappError` whose `code` is the failure. The host acks it first, except for a refusal (`unsupported`, `not_declared`, `invalid_params`, `busy` and `rate_limited`). `timeout` is the exception, below. `ads.showRewarded` paces ads with a `rate_limited` decline and never the error code, so naming it there throws.' ``

##### dropped

> `readonly` **dropped**: `` "The host never takes the request: no ack and no answer. It rejects with `internal` after `ACK_TIMEOUT_MS`, whatever its own `timeoutMs`." `` = `` 'The host never takes the request: no ack and no answer. It rejects with `internal` after `ACK_TIMEOUT_MS`, whatever its own `timeoutMs`.' ``

##### lateMs

> `readonly` **lateMs**: `"The host takes the request after the given milliseconds: no ack until then. If the page gave up first and cancelled, the host drops the request and does nothing for it."` = `'The host takes the request after the given milliseconds: no ack until then. If the page gave up first and cancelled, the host drops the request and does nothing for it.'`

##### slowMs

> `readonly` **slowMs**: `"The host acks the request, then answers after the given milliseconds with the request's handler result. An ad starts showing after the delay, so a cancel before then drops it."` = `"The host acks the request, then answers after the given milliseconds with the request's handler result. An ad starts showing after the delay, so a cancel before then drops it."`

##### timeout

> `readonly` **timeout**: `` "The host acks the request and never answers, so it rejects with `timeout` after its own `timeoutMs`, the method's by default, counted from the ack. `ads.showRewarded` has no timeout, so its page waits until its `signal` aborts." `` = `` "The host acks the request and never answers, so it rejects with `timeout` after its own `timeoutMs`, the method's by default, counted from the ack. `ads.showRewarded` has no timeout, so its page waits until its `signal` aborts." ``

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
