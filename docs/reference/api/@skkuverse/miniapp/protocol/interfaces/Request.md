---
title: "@skkuverse/miniapp/protocol Request (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: Request

A request as it arrives at the app. Its method may be one the app does not
know, and its params may fail the method's guard, so the app answers
`unsupported`, `not_declared` or `invalid_params` rather than leaving the
page to time out. `params` is what the method's guard rebuilt from the
fields it declares, never the page's own object, and null when the method is
unknown or the guard refused them: the app answers and reads nothing.

A field a method takes whole passes through as parsed JSON, on a request or a
notification: `backend.call`'s `data` and `analytics.track`'s `params`. Either
may carry an own `__proto__` key, so the app must not merge one into another
object (`Object.assign`, a spread or a deep merge).

## Properties

### id

> **id**: `string`

***

### method

> **method**: `string`

***

### params

> **params**: `Record`\<`string`, `unknown`\> \| `null`
