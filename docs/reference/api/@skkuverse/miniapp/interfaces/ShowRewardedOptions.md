---
title: "@skkuverse/miniapp ShowRewardedOptions (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: ShowRewardedOptions

## Properties

### placement

> **placement**: `string`

Where the page offers the ad: `[a-z][a-z0-9-]{0,31}`, such as `revive`. The app holds the ad unit for it.

***

### signal?

> `optional` **signal?**: `AbortSignal`

Abort to stop waiting: the call rejects with `cancelled` and the app is told. The app shows no ad that has not
started, and keeps the grant of one that has. After the app's ack this is the only way out of the wait: the call
has no timeout then.
