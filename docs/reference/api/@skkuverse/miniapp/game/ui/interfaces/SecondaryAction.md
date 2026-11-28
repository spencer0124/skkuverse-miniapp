---
title: "@skkuverse/miniapp/game/ui SecondaryAction (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: SecondaryAction

A button below the primary one, for a way out of the screen or a side trip from it.

## Properties

### label

> **label**: `string`

## Methods

### available()?

> `optional` **available**(): `boolean`

Whether to draw the button, asked each time the screen is shown, and always when left out. Pass a domain's
`isSupported`, or `App.canClose`, so a button whose call would throw is never drawn, however late the host came.

#### Returns

`boolean`

***

### onPress()

> **onPress**(): `void`

#### Returns

`void`
