---
title: "@skkuverse/miniapp CallOptions (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: CallOptions

## Properties

### signal?

> `optional` **signal?**: `AbortSignal`

Abort to stop waiting: the call rejects with `cancelled` and the app is told. What the callable already did is not undone.

***

### timeoutMs?

> `optional` **timeoutMs?**: `number`

How long to wait for the answer once the app has taken the call, in whole milliseconds. The method's own wait, longer than a callable client's default, when left out.
