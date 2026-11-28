---
title: "@skkuverse/miniapp/testing resolvePreset (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: resolvePreset()

> **resolvePreset**(`name`): [`HostPreset`](../interfaces/HostPreset.md)

The preset a name stands for. Throws for a name no preset has, so a typo cannot leave a test on the default host.

## Parameters

### name

`"granted"` \| `"nothing-granted"` \| `"no-host"` \| `"late-host"` \| `"slow-init"`

## Returns

[`HostPreset`](../interfaces/HostPreset.md)
