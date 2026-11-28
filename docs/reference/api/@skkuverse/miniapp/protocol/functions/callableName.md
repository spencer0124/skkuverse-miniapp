---
title: "@skkuverse/miniapp/protocol callableName (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: callableName()

> **callableName**(`id`, `fn`): `string`

The Cloud Functions name the host calls for `fn`, a name from the manifest's
`backend.functions` of the miniapp `id`. An id is `a-z`, `0-9` and `-`, and a
function name has no `_`, so the last `_` splits the two and the result names
one `(id, fn)` pair.

## Parameters

### id

`string`

### fn

`string`

## Returns

`string`
