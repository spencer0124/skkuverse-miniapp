---
title: "@skkuverse/miniapp/testing FakeAds (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: FakeAds

The host's ads, as a test scripts them.

## Properties

### available?

> `optional` **available?**: `Readonly`\<`Record`\<`string`, `boolean`\>\>

The placements the host has an ad loaded for when the page is ready, and those it has not. It sends each as
`ads.availability`, held until `app.ready` like any event. Later changes go through `send('ads.availability', …)`.

## Methods

### showRewarded()?

> `optional` **showRewarded**(`params`): [`RewardOutcome`](../../README.md#rewardoutcome) \| `Promise`\<[`RewardOutcome`](../../README.md#rewardoutcome)\>

How an ad ends. Called when an ad starts showing, once for each `ads.showRewarded` the host takes, and not for
one the page cancelled before then. Return `{ granted: true, rewardId }` to grant, with a new `rewardId` for each
grant, or a decline. Without it, every ad is `{ granted: false, reason: 'unavailable' }`, a host with no ad to
show. A script that throws or rejects is answered `internal`.

#### Parameters

##### params

###### placement

`string`

#### Returns

[`RewardOutcome`](../../README.md#rewardoutcome) \| `Promise`\<[`RewardOutcome`](../../README.md#rewardoutcome)\>
