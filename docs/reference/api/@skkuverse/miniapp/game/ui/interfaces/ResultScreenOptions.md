---
title: "@skkuverse/miniapp/game/ui ResultScreenOptions (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: ResultScreenOptions

The screens are styled by `@skkuverse/miniapp/game/ui/style.css`, which a game imports once. Their text is plain
text, never markup.

## Extends

- `ScreenOptions`

## Properties

### colors?

> `optional` **colors?**: [`GameScreenColors`](GameScreenColors.md)

#### Inherited from

`ScreenOptions.colors`

***

### parent?

> `optional` **parent?**: `HTMLElement`

Where the screen is added. Defaults to `document.body`.

#### Inherited from

`ScreenOptions.parent`

***

### restartLabel

> **restartLabel**: `string`

***

### scoreLabel

> **scoreLabel**: `string`

The word beside the score, such as "Score".

***

### secondary?

> `optional` **secondary?**: readonly [`SecondaryAction`](SecondaryAction.md)[]

Up to three more buttons, drawn in this order below the primary one: leave the game, switch the sound, open a ranking. More throws.

#### Inherited from

`ScreenOptions.secondary`

***

### subtitle?

> `optional` **subtitle?**: `string`

#### Inherited from

`ScreenOptions.subtitle`

***

### title

> **title**: `string`

#### Inherited from

`ScreenOptions.title`

## Methods

### onRestart()

> **onRestart**(): `void`

#### Returns

`void`
