---
title: "@skkuverse/miniapp/game bootGame (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: bootGame()

> **bootGame**(`handlers`, `options?`): () => `void`

Boot a game page. Call it first in the page's entry.

It installs the page guard, subscribes to `app.visibility` (and to `app.back` when the page has an `onBack`), and
sends `app.ready` once the entry module has run to its end, so a handler can name anything the module declares
after this call. A host that does not appear within the wait leaves the page playing on its own, as in a browser.

Returns the function that stops listening. For tests and hot reloads.

## Parameters

### handlers

[`GameHandlers`](../interfaces/GameHandlers.md)

### options?

`HostWatchOptions` = `{}`

## Returns

() => `void`
