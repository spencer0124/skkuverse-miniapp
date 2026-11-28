---
title: "@skkuverse/miniapp/game GameHandlers (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: GameHandlers

What a game page does when the app around it speaks. The page draws every screen, so these are events, not
orders: the page decides what each one means for its run.

## Methods

### onBack()?

> `optional` **onBack**(): `void`

The player pressed Android's back button. Taking it takes the button from the app, whose default is to ask the
player to confirm leaving, so the page must offer a way out: `App.close()`. A page that passes no `onBack` keeps
the default.

#### Returns

`void`

***

### onPause()

> **onPause**(): `void`

The page is hidden: the app went to the background, or another screen covers it. Stop the run's clock. Called
once per hiding, and never while the page is already hidden.

#### Returns

`void`

***

### onReady()?

> `optional` **onReady**(): `void`

The host is connected and the app's calls work: `App.canClose()` and every domain's `isSupported()` are true from
here, however late the host came. Called once, after the handshake, and never in a browser. Redraw what waited on
them, such as a leave button.

#### Returns

`void`

***

### onResume()?

> `optional` **onResume**(): `void`

The page is visible again. Called after every hiding, including one that found the run already paused by the
player, so the page decides whether to unpause: resume here only a run that the hiding paused, or keep it paused
until the player taps.

#### Returns

`void`

***

### onSilence()?

> `optional` **onSilence**(`silent`): `void`

`true` the moment the page is hidden and `false` when it is visible again, for the page's audio. Sound stops at
once in the background, and plays again on return, whether or not the run resumes.

#### Parameters

##### silent

`boolean`

#### Returns

`void`
