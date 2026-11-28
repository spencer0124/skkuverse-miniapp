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
after this call. That is one microtask: an entry module with a top-level `await` before those declarations has not
run to its end by then, so declare what a handler names above the `await`, or call `bootGame` after it.

A host that does not appear within the wait leaves the page playing on its own, as in a browser, and says nothing.
The SDK goes on looking, slowly, and connects a host that comes later: the handlers then hear what the host held.
A handshake that breaks for any other reason surfaces as an error. A handler that throws does not keep the others
from running, and its error surfaces too.

Returns the function that stops listening and looking. For tests and hot reloads.

## Parameters

### handlers

[`GameHandlers`](../interfaces/GameHandlers.md)

### options?

`HostWatchOptions` = `{}`

## Returns

() => `void`
