---
title: "@skkuverse/miniapp notify (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: notify()

> **notify**\<`M`\>(`method`, `params`): `void`

Send a notification. A no-op outside the app and for a method the app does
not grant. There is no answer, so never depend on it having happened.

## Type Parameters

### M

`M` *extends* `"haptic.impact"` \| `"link.open"` \| `"map.openPlace"` \| `"miniapp.open"` \| `"share.open"` \| `"analytics.track"` \| `"app.ready"` \| `"shell.set"` \| `"game.ready"` \| `"game.start"` \| `"game.phase"` \| `"game.layout"` \| `"game.over"`

## Parameters

### method

`M`

### params

[`NotifyParams`](../protocol/README.md#notifyparams)\[`M`\]

## Returns

`void`
