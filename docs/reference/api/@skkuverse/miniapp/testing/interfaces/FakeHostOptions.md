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
capability, on `ZERO_VIEWPORT`, and answers `game.ready` with `game.init` on a
microtask, as the app's delivery is asynchronous. `init` defaults to a best of
0 and sound on, and `false` leaves `init()` to the test. A field passed here
wins over the same field of the preset.

A capability is `granted` when the page declares it and the host supports it,
`unsupported` when it declares it and `unsupported` names it, and
`not_declared` otherwise. A request for a method the host does not grant is
answered with that state as its error code, and a notification for one is
dropped: it is logged, and nothing follows from it.

Like the app, the host holds every event until the page sends `app.ready`
and delivers them then, in order, so an early `app.back` is not lost.

## Extends

- [`HostPreset`](HostPreset.md)

## Properties

### capabilities?

> `optional` **capabilities?**: readonly (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"`)[]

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

### init?

> `optional` **init?**: `false` \| `Partial`\<[`GameInit`](../../protocol/interfaces/GameInit.md)\>

What the host answers `game.ready` with, or `false` to leave `init()` to the test.

#### Inherited from

[`HostPreset`](HostPreset.md).[`init`](HostPreset.md#init)

***

### initDelayMs?

> `optional` **initDelayMs?**: `number`

Milliseconds the host waits before it answers `game.ready` with `game.init`. `Infinity` is never.

#### Inherited from

[`HostPreset`](HostPreset.md).[`initDelayMs`](HostPreset.md#initdelayms)

***

### presentation?

> `optional` **presentation?**: [`Presentation`](../../protocol/README.md#presentation)

How the host presents the page. A `game` host also serves the game methods.

#### Inherited from

[`HostPreset`](HostPreset.md).[`presentation`](HostPreset.md#presentation)

***

### preset?

> `optional` **preset?**: `"granted"` \| `"nothing-granted"` \| `"no-host"` \| `"late-host"` \| `"slow-init"`

A named host state: `granted`, `nothing-granted`, `no-host`, `late-host` or `slow-init`.

***

### unsupported?

> `optional` **unsupported?**: readonly (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"`)[]

Declared capabilities this host cannot serve, which a page meets as `unsupported`.

#### Inherited from

[`HostPreset`](HostPreset.md).[`unsupported`](HostPreset.md#unsupported)

***

### viewport?

> `optional` **viewport?**: [`Viewport`](../../protocol/interfaces/Viewport.md)

#### Inherited from

[`HostPreset`](HostPreset.md).[`viewport`](HostPreset.md#viewport)
