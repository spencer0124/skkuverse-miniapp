---
title: "@skkuverse/miniapp/game/ui ResultContent (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: ResultContent

What a result screen shows for one run. Every value is text the page has already formatted.

## Properties

### best?

> `optional` **best?**: `string`

A line under the score, such as "New best!" or "Best 1,240".

***

### score

> **score**: `string`

***

### stats?

> `optional` **stats?**: readonly `object`[]

Figures that describe the run. Shown, never submitted.
