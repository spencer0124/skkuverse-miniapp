---
title: "@skkuverse/miniapp/game/ui ResultScreenOptions (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: ResultScreenOptions

The start, pause and result screens a game page draws itself, since the app draws only its bar. They are plain DOM:
each function returns a screen with `show()`, `hide()` and `destroy()`, takes the text and colors the game wants,
and calls back when a button is pressed. A page that does not import this entry pays nothing for it.

The screens are styled by `@skkuverse/miniapp/game/ui/style.css`, which a game imports once. It is a file, because
the game headers allow no inline `<style>`. Their text is plain text, never markup.

It imports no package, and not the SDK: the rewarded offer takes the page's `available()` and `refresh()` it calls,
so a page wires it to `Ads` itself.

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
