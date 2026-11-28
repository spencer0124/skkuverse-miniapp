---
title: "@skkuverse/miniapp request (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: request()

> **request**\<`M`\>(`method`, `params`, `__namedParameters?`): `Promise`\<`unknown`\>

Send a request and await the app's answer. Rejects with a `MiniappError`
before anything is sent when the host does not serve the method: its code is
`not_declared` or `unsupported`, the state the host reports, and `unsupported`
outside the app. Otherwise `timeout` when no answer arrives in `timeoutMs`
(the method's own by default), or whatever code the app sent.

## Type Parameters

### M

`M` *extends* `"backend.call"` \| `"ads.showRewarded"`

## Parameters

### method

`M`

### params

[`RequestParams`](../protocol/README.md#requestparams)\[`M`\]

### \_\_namedParameters?

#### timeoutMs?

`number`

## Returns

`Promise`\<`unknown`\>
