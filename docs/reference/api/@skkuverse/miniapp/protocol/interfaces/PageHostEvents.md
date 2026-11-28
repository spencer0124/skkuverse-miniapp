---
title: "@skkuverse/miniapp/protocol PageHostEvents (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: PageHostEvents

Events the host sends every page. The page draws every screen, so the host
tells it what the player did to the app around it, and the page decides.

## Extended by

- [`HostEvents`](HostEvents.md)

## Properties

### app.back

> **app.back**: `Record`\<`string`, `never`\>

The player pressed Android's back button. The page decides what it means: pause a run, close a sheet or leave.

***

### app.visibility

> **app.visibility**: `object`

The page was hidden or shown again: the app went to the background, or another screen covers it. A page that runs a clock pauses itself while it is not visible.

#### visible

> **visible**: `boolean`

***

### viewport.changed

> **viewport.changed**: [`Viewport`](Viewport.md)

The safe-area insets changed, after a rotation for example.
