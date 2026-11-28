---
title: "@skkuverse/miniapp/protocol grantState (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: grantState()

> **grantState**(`entry`, `page`): [`CapabilityState`](../README.md#capabilitystate)

Whether the host serves `entry` to this page: `granted`, or the reason it
does not. A `game` method is `not_declared` for a page that is not a game,
and an `every-page` method is always `granted`.

## Parameters

### entry

\{ `grant`: `"haptic"`; `guard`: (`p`) => \{ `style`: [`HapticStyle`](../../README.md#hapticstyle); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"haptic.impact"`; \} \| \{ `grant`: `"link"`; `guard`: (`p`) => \{ `appUrl?`: `string`; `url`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"link.open"`; \} \| \{ `grant`: `"map"`; `guard`: (`p`) => \{ `place`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"map.openPlace"`; \} \| \{ `grant`: `"miniapp"`; `guard`: (`p`) => \{ `target`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"miniapp.open"`; \} \| \{ `grant`: `"share"`; `guard`: (`p`) => \{ `text?`: `string`; `url`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"share.open"`; \} \| \{ `grant`: `"analytics"`; `guard`: (`p`) => \{ `event`: `string`; `params?`: `Record`\<`string`, `unknown`\>; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"analytics.track"`; \} \| \{ `grant`: `"every-page"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.ready"`; \} \| \{ `grant`: `"every-page"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.close"`; \} \| \{ `grant`: `"every-page"`; `guard`: (`p`) => \{ `enabled`: `boolean`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.interceptBack"`; \} \| \{ `grant`: `"shell"`; `guard`: (`p`) => `Partial`\<`Pick`\<[`ShellConfig`](../../interfaces/ShellConfig.md), `"header"` \| `"statusBar"` \| `"background"`\>\> \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"shell.set"`; \} \| \{ `grant`: `"backend"`; `guard`: (`p`) => \{ `data?`: `unknown`; `fn`: `string`; \} \| `null`; `kind`: `"request"`; `maxParamsBytes`: `16384`; `name`: `"backend.call"`; `timeoutMs`: `75000`; \} \| \{ `grant`: `"ads.rewarded"`; `guard`: (`p`) => \{ `placement`: `string`; \} \| `null`; `kind`: `"request"`; `maxParamsBytes`: `2048`; `name`: `"ads.showRewarded"`; `timeoutMs`: `120000`; \} \| \{ `grant`: `"game"`; `guard`: (`p`) => `object`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.ready"`; \} \| \{ `grant`: `"game"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.start"`; \} \| \{ `grant`: `"game"`; `guard`: (`p`) => \{ `phase`: [`GamePhase`](../README.md#gamephase); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.phase"`; \} \| \{ `grant`: `"game"`; `guard`: (`p`) => \{ `rect`: [`GameRect`](../interfaces/GameRect.md); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.layout"`; \} \| \{ `grant`: `"game"`; `guard`: (`p`) => [`GameOver`](../interfaces/GameOver.md) \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.over"`; \}

#### Type Literal

\{ `grant`: `"game"`; `guard`: (`p`) => [`GameOver`](../interfaces/GameOver.md) \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.over"`; \}

##### grant

`"game"` = `'game'`

##### guard

(`p`) => [`GameOver`](../interfaces/GameOver.md) \| `null` = `guards.gameOver`

##### kind

`"notify"` = `'notify'`

##### maxParamsBytes

`2048` = `SMALL`

##### name

`"game.over"` = `'game.over'`

### page

[`PageGrants`](../interfaces/PageGrants.md)

## Returns

[`CapabilityState`](../README.md#capabilitystate)
