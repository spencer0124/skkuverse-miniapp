---
title: "@skkuverse/miniapp/game/ui GameScreen (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: GameScreen\<Content\>

A screen a game page shows over its canvas. It is a dialog: it takes focus when shown and gives it back when hidden.

## Type Parameters

### Content

`Content` = `undefined`

## Properties

### element

> `readonly` **element**: `HTMLElement`

## Methods

### destroy()

> **destroy**(): `void`

Remove the screen from the page.

#### Returns

`void`

***

### hide()

> **hide**(): `void`

#### Returns

`void`

***

### show()

> **show**(`content?`): `void`

Show the screen, with what it displays this time, and focus its primary button.

#### Parameters

##### content?

`Content`

#### Returns

`void`
