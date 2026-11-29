---
title: "@skkuverse/miniapp/react MiniappRoot (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: MiniappRoot()

> **MiniappRoot**(`__namedParameters`): `Element`

The root every miniapp renders inside. Outside the app it blocks by default
(see `browser`). It also guarantees the `--sv-*` CSS variables exist: the
app sets them before the page loads, and outside it they are set here, to
the browser's `env(safe-area-inset-*)` or to `mockViewport`, so
`var(--sv-inset-top)` never falls through.

Once it has mounted it calls `App.ready()`, the handshake that turns on every
other call, so a page under it need not. A failure is logged with
`console.warn`, never thrown into React, and `ready()` can be called again.

A host that arrives late, as Android's can after a slow load, lifts the gate
and the dev banner without a reload: the root follows the handshake, not a
single read of `window.skkuverse`.

## Parameters

### \_\_namedParameters

[`MiniappRootProps`](../interfaces/MiniappRootProps.md)

## Returns

`Element`
