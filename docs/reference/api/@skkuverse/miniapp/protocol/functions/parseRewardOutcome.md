---
title: "@skkuverse/miniapp/protocol parseRewardOutcome (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: parseRewardOutcome()

> **parseRewardOutcome**(`value`): [`RewardOutcome`](../../README.md#rewardoutcome) \| `null`

The outcome in a host's answer, rebuilt from its two fields, or null for anything else. Fails closed: a result
that is not exactly a grant with an id, or a decline with a known reason, grants nothing.

## Parameters

### value

`unknown`

## Returns

[`RewardOutcome`](../../README.md#rewardoutcome) \| `null`
