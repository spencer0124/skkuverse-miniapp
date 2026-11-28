---
title: "@skkuverse/miniapp/protocol capabilityState (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: capabilityState()

> **capabilityState**(`map`, `capability`): [`CapabilityState`](../README.md#capabilitystate)

What a host's map says about `capability`. A key the map leaves out, an
inherited key, and a value that is not one of the three states, read as
`unsupported`: the page is told nothing it can act on, and nothing breaks.
WHY: only an own key is a grant, so a polluted `Object.prototype` or a map built on another object grants nothing.

## Parameters

### map

`Readonly`\<`Partial`\<`Record`\<[`Capability`](../README.md#capability), `unknown`\>\>\>

### capability

`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`

## Returns

[`CapabilityState`](../README.md#capabilitystate)
