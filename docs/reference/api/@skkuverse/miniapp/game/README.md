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

- [GameClient](interfaces/GameClient.md)
- [GameHandlers](interfaces/GameHandlers.md)

## Type Aliases

### BootOptions

> **BootOptions** = `HostWatchOptions`

The client a game page boots through: `bootGame` finds the host, says
`game.ready`, waits for `game.init`, reports the run and hands the host's
events to the page. It imports no package, so a game's bundle carries
nothing beyond this SDK's own code.

`installPageGuard` is what `bootGame` installs first.

## Variables

### HOST\_POLL\_MS

> `const` **HOST\_POLL\_MS**: `50` = `50`

How often `watchHost` looks for the host while it is not there yet.

***

### HOST\_SLOW\_POLL\_MS

> `const` **HOST\_SLOW\_POLL\_MS**: `1000` = `1_000`

How often `watchHost` keeps looking for the host after `HOST_WAIT_MS`.

***

### HOST\_WAIT\_MS

> `const` **HOST\_WAIT\_MS**: `10000` = `10_000`

How long `watchHost` looks every `HOST_POLL_MS` before it says the host did not come.
WHY: Android can run the host's first bootstrap on a document it then replaces, and the app injects it again once
loading ends, which a slow network makes late. 10 s covers that and still bounds a plain browser's wait.

## Functions

- [bootGame](functions/bootGame.md)
- [installPageGuard](functions/installPageGuard.md)

## References

### GameInit

Re-exports [GameInit](../protocol/interfaces/GameInit.md)

***

### GameOver

Re-exports [GameOver](../protocol/interfaces/GameOver.md)

***

### GamePhase

Re-exports [GamePhase](../protocol/README.md#gamephase)

***

### GameRect

Re-exports [GameRect](../protocol/interfaces/GameRect.md)

***

### GameStats

Re-exports [GameStats](../protocol/README.md#gamestats)

***

### HapticStyle

Re-exports [HapticStyle](../README.md#hapticstyle)

***

### Viewport

Re-exports [Viewport](../protocol/interfaces/Viewport.md)
