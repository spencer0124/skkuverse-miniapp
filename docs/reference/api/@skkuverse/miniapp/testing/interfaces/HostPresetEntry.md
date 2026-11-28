---
title: "@skkuverse/miniapp/testing HostPresetEntry (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: HostPresetEntry

A preset and the sentence the docs give it.

## Extends

- [`HostPreset`](HostPreset.md)

## Properties

### capabilities?

> `optional` **capabilities?**: readonly (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`)[]

What the page's manifest declares. The host grants each one it supports.

#### Inherited from

[`HostPreset`](HostPreset.md).[`capabilities`](HostPreset.md#capabilities)

***

### hostDelayMs?

> `optional` **hostDelayMs?**: `number`

Milliseconds before `install()` takes effect: the page boots first and the
host appears later. `Infinity` is a host that never appears.

#### Inherited from

[`HostPreset`](HostPreset.md).[`hostDelayMs`](HostPreset.md#hostdelayms)

***

### note

> **note**: `string`

***

### presentation?

> `optional` **presentation?**: [`Presentation`](../../protocol/README.md#presentation)

Which bar the host draws over the page. It grants nothing.

#### Inherited from

[`HostPreset`](HostPreset.md).[`presentation`](HostPreset.md#presentation)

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
