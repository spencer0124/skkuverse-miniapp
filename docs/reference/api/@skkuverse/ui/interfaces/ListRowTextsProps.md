---
title: "@skkuverse/ui ListRowTextsProps (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: ListRowTextsProps

## Properties

### align?

> `optional` **align?**: `"left"` \| `"right"`

#### Default

`'left'`

***

### bottom?

> `optional` **bottom?**: `ReactNode`

***

### bottomProps?

> `optional` **bottomProps?**: [`ListRowTextLineProps`](../README.md#listrowtextlineprops)

***

### marginTop?

> `optional` **marginTop?**: `number`

***

### middle?

> `optional` **middle?**: `ReactNode`

***

### middleProps?

> `optional` **middleProps?**: [`ListRowTextLineProps`](../README.md#listrowtextlineprops)

***

### top?

> `optional` **top?**: `ReactNode`

***

### topProps?

> `optional` **topProps?**: [`ListRowTextLineProps`](../README.md#listrowtextlineprops)

***

### ~~type?~~

> `optional` **type?**: `string`

#### Deprecated

Use `align`, and pass only the lines to show: `Right2RowTypeA` is `align="right"` with `top` and
`bottom`. With a `type`, its digit says how many lines show and `Right` aligns them right.
