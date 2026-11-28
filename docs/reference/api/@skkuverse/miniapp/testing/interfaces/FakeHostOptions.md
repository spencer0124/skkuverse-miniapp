---
title: "@skkuverse/miniapp/testing FakeHostOptions (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: FakeHostOptions

Without a `preset`, the host presents the page as a game that declares no
capability, on `ZERO_VIEWPORT`. The presentation picks the host's bar and grants
nothing. A field passed here wins over the same field of the preset.

A capability is `granted` when the page declares it and the host supports it,
`unsupported` when it declares it and `unsupported` names it, and
`not_declared` otherwise. A request for a method the host does not grant is
answered with that state as its error code, and a notification for one is
dropped: it is logged, and nothing follows from it.

Like the app, the host holds every event until the page sends `app.ready`
and delivers them then, in order, so an early `app.back` is not lost.

A request the host accepts gets an ack before its answer: it parsed, the page is granted the
method and the guard passed its params. A refusal gets its error response and no ack.

A request the page cancels is dropped: the host answers nothing for it, and starts nothing for it. This holds for a
request still on its way (`{ lateMs }`) and for an ad that has not started showing (`{ slowMs }`). An ad that has
started is kept: its grant is recorded in `grants` though the page, which stopped waiting, hears nothing.

## Extends

- [`HostPreset`](HostPreset.md)

## Properties

### ads?

> `optional` **ads?**: [`FakeAds`](FakeAds.md)

What the host's ads do. Giving it declares and grants `ads.rewarded`.

***

### backend?

> `optional` **backend?**: `Readonly`\<`Record`\<`string`, [`CallableStub`](../README.md#callablestub)\>\>

The manifest's `backend.functions`, each with the stub that stands in for its callable. Giving it declares and
grants `backend`. A `backend.call` for a name that is not a key is refused with `not_declared`. Without it, the
host lists no function and answers every `backend.call` with `null`.

***

### capabilities?

> `optional` **capabilities?**: readonly (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`)[]

What the page's manifest declares. The host grants each one it supports.

#### Inherited from

[`HostPreset`](HostPreset.md).[`capabilities`](HostPreset.md#capabilities)

***

### failureModes?

> `optional` **failureModes?**: `Readonly`\<`Record`\<`string`, [`FailureMode`](../README.md#failuremode)\>\>

What the host does to the request methods it names. A named method joins the
host's grants: its capability is declared and supported, so the request meets
the mode and not the grant check.

***

### hostDelayMs?

> `optional` **hostDelayMs?**: `number`

Milliseconds before `install()` takes effect: the page boots first and the
host appears later. `Infinity` is a host that never appears.

#### Inherited from

[`HostPreset`](HostPreset.md).[`hostDelayMs`](HostPreset.md#hostdelayms)

***

### presentation?

> `optional` **presentation?**: [`Presentation`](../../protocol/README.md#presentation)

Which bar the host draws over the page. It grants nothing.

#### Inherited from

[`HostPreset`](HostPreset.md).[`presentation`](HostPreset.md#presentation)

***

### preset?

> `optional` **preset?**: `"granted"` \| `"nothing-granted"` \| `"no-host"` \| `"late-host"`

A named host state: `granted`, `nothing-granted`, `no-host` or `late-host`.

***

### unsupported?

> `optional` **unsupported?**: readonly (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`)[]

Declared capabilities this host cannot serve, which a page meets as `unsupported`.

#### Inherited from

[`HostPreset`](HostPreset.md).[`unsupported`](HostPreset.md#unsupported)

***

### viewport?

> `optional` **viewport?**: [`Viewport`](../../protocol/interfaces/Viewport.md)

#### Inherited from

[`HostPreset`](HostPreset.md).[`viewport`](HostPreset.md#viewport)
