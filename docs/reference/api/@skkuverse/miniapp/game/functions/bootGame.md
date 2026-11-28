---
title: "@skkuverse/miniapp/game bootGame (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: bootGame()

> **bootGame**(`handlers`, `options?`): [`GameClient`](../interfaces/GameClient.md)

Boot a game page. Call it first in the page's entry.

In order: installs the page guard, subscribes to the host's events, then
looks for the host (`watchHost`) and, once it is there, shakes hands with
`App.ready()` and sends `game.ready`. It looks every `pollMs` for `waitMs`,
then calls `onNoHost`, then keeps looking every `slowPollMs` and on `load`
and `pageshow` until the host appears: a host that is merely late still gets
its game. A host that does not present the page as a game ends the search.
A run may start only after `game.init`.

It installs no visibility or focus handler: pausing is the host's call. A
page that wants to know how often it was hidden counts it for telemetry.

## Parameters

### handlers

[`GameHandlers`](../interfaces/GameHandlers.md)

### options?

`HostWatchOptions` = `{}`

## Returns

[`GameClient`](../interfaces/GameClient.md)
