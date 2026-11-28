---
title: "@skkuverse/miniapp/game/ui createRewardedOfferScreen (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: createRewardedOfferScreen()

> **createRewardedOfferScreen**(`options`): [`GameScreen`](../interfaces/GameScreen.md)

The offer to watch a rewarded ad: the reward in plain words, a button to watch and a button to decline. The watch
button is off while no ad is ready, and the screen says why. Nothing here plays an ad: only a press on the watch
button calls `onWatch`.

## Parameters

### options

[`RewardedOfferOptions`](../interfaces/RewardedOfferOptions.md)

## Returns

[`GameScreen`](../interfaces/GameScreen.md)
