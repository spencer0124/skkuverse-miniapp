---
title: "@skkuverse/miniapp/protocol PageHostEvents (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: PageHostEvents

Events the host sends a page. The page draws every screen, so the host
tells it what the player did to the app around it, and the page decides.

## Properties

### ads.availability

> **ads.availability**: `object`

An ad for `placement` is loaded and ready to show, or it is not any more. Sent only to a page that declares
`ads.rewarded`: once for each placement the page may offer, when it is ready, and again at each change. The host
sends `available: false` as soon as it starts to show the ad, and `true` once the next one has loaded.

#### available

> **available**: `boolean`

#### placement

> **placement**: `string`

***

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
