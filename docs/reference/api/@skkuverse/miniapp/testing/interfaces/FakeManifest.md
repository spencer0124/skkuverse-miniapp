---
title: "@skkuverse/miniapp/testing FakeManifest (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: FakeManifest

The fields of a v3 manifest the host reads. A manifest `parseManifest` returned fits, and so does an object with
only these fields. Every field has a default: a game page that declares no capability and has no backend.

## Properties

### backend?

> `readonly` `optional` **backend?**: [`FakeBackend`](../README.md#fakebackend)

For `firebase`, `functions` is what a `backend.call` may name: any other name is refused `not_declared`.

***

### capabilities?

> `readonly` `optional` **capabilities?**: readonly (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`)[]

What the page declares. The host grants each one it supports. `backend` goes with `backend.kind` `firebase` and with nothing else, as the manifest requires.

***

### id?

> `readonly` `optional` **id?**: `string`

The miniapp id, which names its callables: `callableName(id, fn)`. Defaults to `fake-host`.

***

### presentation?

> `readonly` `optional` **presentation?**: [`Presentation`](../../protocol/README.md#presentation)

Which bar the host draws over the page. It grants nothing.
