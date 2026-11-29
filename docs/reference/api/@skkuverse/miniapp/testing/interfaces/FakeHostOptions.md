---
title: "@skkuverse/miniapp/testing FakeHostOptions (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: FakeHostOptions

The one shape a fake host is built from.

A capability is `granted` when the manifest declares it and the host supports it, `unsupported` when it declares it
and `unsupported` names it, and `not_declared` otherwise. A request for a method the host does not grant is answered
with that state as its error code, and a notification for one is dropped: it is logged, and nothing follows from it.
Handlers and failures never grant a capability: a page that did not declare `backend` meets `not_declared` whatever
`handlers['backend.call']` does.

Like the app, the host holds every event until the page sends `app.ready` and delivers them then, in order, so an
early `app.back` is not lost.

A request the host accepts gets an ack before its answer: it parsed, the page is granted the method and the guard
passed its params. A refusal gets its error response and no ack.

A request the page cancels is dropped: the host answers nothing for it, and starts nothing for it. This holds for a
request still on its way (`{ lateMs }`) and for an ad that has not started showing (`{ slowMs }`). An ad that has
started is kept: its grant is recorded in `grants` though the page, which stopped waiting, hears nothing.

## Properties

### adsAvailable?

> `optional` **adsAvailable?**: `Readonly`\<`Record`\<`string`, `boolean`\>\>

The placements the host has an ad loaded for when the page is ready, and those it has not, for a page that
declares `ads.rewarded`. The host sends each as `ads.availability`, held until `app.ready` like any event. Later
changes go through `send('ads.availability', …)`. For a placement named `true`, the host also sends
`available: false` as its ad starts showing, and `true` once the ad ended, as the app does when the next one has
loaded. After an ad that ended `no_fill` it sends no `true`, because none was ready. A placement named `false`, or
not named, gets no event from an ad.

***

### failures?

> `optional` **failures?**: [`FakeFailures`](../README.md#fakefailures)

What the host does to the request methods it names, instead of answering them.

***

### handlers?

> `optional` **handlers?**: [`FakeHandlers`](../README.md#fakehandlers)

How the host answers each request method.

***

### hostDelayMs?

> `optional` **hostDelayMs?**: `number`

Milliseconds before `install()` takes effect: the page boots first and the host appears later, as Android injects
it after a slow load. `Infinity` is a host that never appears, as in a plain browser. A delay is `Infinity` or 0 to
2147483647 ms, and `createFakeHost` throws a `RangeError` for any other value.

***

### manifest?

> `optional` **manifest?**: [`FakeManifest`](FakeManifest.md)

***

### unsupported?

> `optional` **unsupported?**: readonly (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`)[]

Declared capabilities this host cannot serve, which a page meets as `unsupported`.

***

### viewport?

> `optional` **viewport?**: [`Viewport`](../../protocol/interfaces/Viewport.md)
