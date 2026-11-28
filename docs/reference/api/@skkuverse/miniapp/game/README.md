---
title: "@skkuverse/miniapp/game"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# @skkuverse/miniapp/game

## Interfaces

- [GameHandlers](interfaces/GameHandlers.md)

## Type Aliases

### BootOptions

> **BootOptions** = [`ReadyOptions`](../README.md#readyoptions)

The small helper a game page boots through. The page draws every screen and the app draws only its bar, so a game
speaks no protocol of its own: `bootGame` installs the page guard, sends `app.ready` and turns the app's
`app.visibility` and `app.back` into the callbacks a game loop wants. Everything else a game asks of the app is
a domain of `@skkuverse/miniapp`, and the shared start, pause and result screens are in
`@skkuverse/miniapp/game/ui`.

It imports no package, so a game's bundle carries nothing beyond this SDK's own code.

## Functions

- [bootGame](functions/bootGame.md)
- [installPageGuard](functions/installPageGuard.md)
