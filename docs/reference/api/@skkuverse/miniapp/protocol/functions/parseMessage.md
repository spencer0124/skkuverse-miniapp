---
title: "@skkuverse/miniapp/protocol parseMessage (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: parseMessage()

> **parseMessage**(`raw`): [`PageMessage`](../README.md#pagemessage) \| `null`

One message from the page, validated, or null. For the app: anything that
does not parse is dropped without a word, like any other untrusted input.

The message and its params are held to the registry's limits in UTF-8 bytes.
A notification must name a notify method with params its guard accepts. A
request (`id` present) is returned whatever its method, so the app can answer
instead of leaving the page to time out: its params are what the method's
guard rebuilt, or null when the method is unknown or the guard refuses them,
and whether the app grants the method is for the app to check. A request over
the limit is dropped like a notification: the SDK refuses one before it
leaves the page. A cancellation names the request it cancels.

## Parameters

### raw

`unknown`

## Returns

[`PageMessage`](../README.md#pagemessage) \| `null`
