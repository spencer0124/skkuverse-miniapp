---
title: "@skkuverse/miniapp/game/ui RewardedOfferOptions (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: RewardedOfferOptions

The offer to watch a rewarded ad. It states the reward, and has a button to watch and a button to decline.

## Properties

### colors?

> `optional` **colors?**: [`GameScreenColors`](GameScreenColors.md)

***

### declineLabel

> **declineLabel**: `string`

The decline button, such as "No thanks". It is always enabled, and always there.

***

### parent?

> `optional` **parent?**: `HTMLElement`

Where the screen is added. Defaults to `document.body`.

***

### reward

> **reward**: `string`

What the player gets for watching, said plainly before they press anything: "Watch a short ad to keep going from
where you stopped." Required and never empty, because an offer that hides its reward breaks the ad policy.

***

### title

> **title**: `string`

***

### unavailableLabel

> **unavailableLabel**: `string`

Why the watch button is off while no ad is ready, such as "No ad is ready right now."

***

### watchLabel

> **watchLabel**: `string`

The watch button, such as "Watch an ad".

## Methods

### available()

> **available**(): `boolean`

Whether an ad is ready, asked each time the screen is shown or refreshed. Pass `() => Ads.isAvailable(placement)`,
and call `refresh()` from `Ads.subscribeAvailability`. While it returns false the watch button is disabled and the
screen says why.

#### Returns

`boolean`

***

### onDecline()

> **onDecline**(): `void`

The player pressed the decline button.

#### Returns

`void`

***

### onWatch()

> **onWatch**(): `void`

The player pressed the watch button, which only a press does: the screen never plays an ad itself. Hide the
offer and ask for the ad here. The button stays off after a press until the next `show()`, and `refresh()` keeps
it off, so a double tap asks for one ad and an availability change while the ad runs never lets a second tap
through. The screen ignores what the handler returns, so an async handler catches its own rejection, which is no
grant, and shows the player what comes next.

#### Returns

`void`
