---
title: "@skkuverse/miniapp/game/ui GameScreenColors (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: GameScreenColors

The colors a game gives its screens, any CSS color. Each one sets a custom property on the screen, so a game keeps
its own look without a stylesheet of its own. What it leaves out takes the design tokens' value.

## Properties

### accent?

> `optional` **accent?**: `string`

The primary button's fill.

***

### accentInk?

> `optional` **accentInk?**: `string`

Text on the primary button.

***

### fill?

> `optional` **fill?**: `string`

The card's fill.

***

### ink?

> `optional` **ink?**: `string`

Text on the card.

***

### scrim?

> `optional` **scrim?**: `string`

The dim behind the card.

***

### softInk?

> `optional` **softInk?**: `string`

Secondary text on the card.
