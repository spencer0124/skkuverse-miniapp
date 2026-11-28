---
title: "@skkuverse/miniapp/protocol resolveCapabilities (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: resolveCapabilities()

> **resolveCapabilities**(`declared`, `supported`): `Readonly`\<`Record`\<[`Capability`](../README.md#capability), [`CapabilityState`](../README.md#capabilitystate)\>\>

The state of every capability, from what the manifest declares and what this
host supports. `not_declared` wins when both apply: the page asked for
nothing, so it is not told what the host lacks.

## Parameters

### declared

readonly (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`)[]

### supported

readonly (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`)[]

## Returns

`Readonly`\<`Record`\<[`Capability`](../README.md#capability), [`CapabilityState`](../README.md#capabilitystate)\>\>
