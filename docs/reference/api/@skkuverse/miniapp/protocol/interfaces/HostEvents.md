---
title: "@skkuverse/miniapp/protocol HostEvents (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: HostEvents

Events the app sends, keyed by name, valued by data.

## Extends

- [`PageHostEvents`](PageHostEvents.md)
- [`GameHostEvents`](GameHostEvents.md)

## Properties

### app.back

> **app.back**: `Record`\<`string`, `never`\>

The player pressed Android's back button. The page decides what it means: pause a run, close a sheet or leave.

#### Inherited from

[`PageHostEvents`](PageHostEvents.md).[`app.back`](PageHostEvents.md#appback)

***

### app.visibility

> **app.visibility**: `object`

The page was hidden or shown again: the app went to the background, or another screen covers it. A page that runs a clock pauses itself while it is not visible.

#### visible

> **visible**: `boolean`

#### Inherited from

[`PageHostEvents`](PageHostEvents.md).[`app.visibility`](PageHostEvents.md#appvisibility)

***

### game.init

> **game.init**: [`GameInit`](GameInit.md)

#### Inherited from

[`GameHostEvents`](GameHostEvents.md).[`game.init`](GameHostEvents.md#gameinit)

***

### game.pause

> **game.pause**: `Record`\<`string`, `never`\>

Stop the run's clock and its audio.

#### Inherited from

[`GameHostEvents`](GameHostEvents.md).[`game.pause`](GameHostEvents.md#gamepause)

***

### game.reset

> **game.reset**: `Record`\<`string`, `never`\>

Back to the title, with no run started: the player closed the result.

#### Inherited from

[`GameHostEvents`](GameHostEvents.md).[`game.reset`](GameHostEvents.md#gamereset)

***

### game.restart

> **game.restart**: `Record`\<`string`, `never`\>

Start a new run straight away.

#### Inherited from

[`GameHostEvents`](GameHostEvents.md).[`game.restart`](GameHostEvents.md#gamerestart)

***

### game.resume

> **game.resume**: `Record`\<`string`, `never`\>

#### Inherited from

[`GameHostEvents`](GameHostEvents.md).[`game.resume`](GameHostEvents.md#gameresume)

***

### game.sound

> **game.sound**: `object`

The player's sound setting changed.

#### on

> **on**: `boolean`

#### Inherited from

[`GameHostEvents`](GameHostEvents.md).[`game.sound`](GameHostEvents.md#gamesound)

***

### viewport.changed

> **viewport.changed**: [`Viewport`](Viewport.md)

The safe-area insets changed, after a rotation for example.

#### Inherited from

[`PageHostEvents`](PageHostEvents.md).[`viewport.changed`](PageHostEvents.md#viewportchanged)
