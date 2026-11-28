---
title: "@skkuverse/miniapp/protocol findMethod (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: findMethod()

> **findMethod**(`name`): \{ `grant`: `"haptic"`; `guard`: (`p`) => \{ `style`: [`HapticStyle`](../../README.md#hapticstyle); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"haptic.impact"`; \} \| \{ `grant`: `"link"`; `guard`: (`p`) => \{ `appUrl?`: `string`; `url`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"link.open"`; \} \| \{ `grant`: `"map"`; `guard`: (`p`) => \{ `place`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"map.openPlace"`; \} \| \{ `grant`: `"miniapp"`; `guard`: (`p`) => \{ `target`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"miniapp.open"`; \} \| \{ `grant`: `"share"`; `guard`: (`p`) => \{ `text?`: `string`; `url`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"share.open"`; \} \| \{ `grant`: `"analytics"`; `guard`: (`p`) => \{ `event`: `string`; `params?`: `Record`\<`string`, `unknown`\>; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"analytics.track"`; \} \| \{ `grant`: `"every-page"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.ready"`; \} \| \{ `grant`: `"every-page"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.close"`; \} \| \{ `grant`: `"every-page"`; `guard`: (`p`) => \{ `enabled`: `boolean`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.interceptBack"`; \} \| \{ `grant`: `"shell"`; `guard`: (`p`) => `Partial`\<`Pick`\<[`ShellConfig`](../../interfaces/ShellConfig.md), `"header"` \| `"statusBar"` \| `"background"`\>\> \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"shell.set"`; \} \| \{ `grant`: `"backend"`; `guard`: (`p`) => \{ `data?`: `unknown`; `fn`: `string`; \} \| `null`; `kind`: `"request"`; `maxParamsBytes`: `16384`; `name`: `"backend.call"`; `timeoutMs`: `75000`; \} \| \{ `grant`: `"ads.rewarded"`; `guard`: (`p`) => \{ `placement`: `string`; \} \| `null`; `kind`: `"request"`; `maxParamsBytes`: `2048`; `name`: `"ads.showRewarded"`; `timeoutMs`: `120000`; \} \| \{ `grant`: `"game"`; `guard`: (`p`) => `object`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.ready"`; \} \| \{ `grant`: `"game"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.start"`; \} \| \{ `grant`: `"game"`; `guard`: (`p`) => \{ `phase`: [`GamePhase`](../README.md#gamephase); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.phase"`; \} \| \{ `grant`: `"game"`; `guard`: (`p`) => \{ `rect`: [`GameRect`](../interfaces/GameRect.md); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.layout"`; \} \| \{ `grant`: `"game"`; `guard`: (`p`) => [`GameOver`](../interfaces/GameOver.md) \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.over"`; \} \| `undefined`

The entry for `name`, or undefined for a name no page may send.

## Parameters

### name

`string`

## Returns

### Type Literal

\{ `grant`: `"haptic"`; `guard`: (`p`) => \{ `style`: [`HapticStyle`](../../README.md#hapticstyle); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"haptic.impact"`; \}

***

### Type Literal

\{ `grant`: `"link"`; `guard`: (`p`) => \{ `appUrl?`: `string`; `url`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"link.open"`; \}

***

### Type Literal

\{ `grant`: `"map"`; `guard`: (`p`) => \{ `place`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"map.openPlace"`; \}

***

### Type Literal

\{ `grant`: `"miniapp"`; `guard`: (`p`) => \{ `target`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"miniapp.open"`; \}

***

### Type Literal

\{ `grant`: `"share"`; `guard`: (`p`) => \{ `text?`: `string`; `url`: `string`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"share.open"`; \}

***

### Type Literal

\{ `grant`: `"analytics"`; `guard`: (`p`) => \{ `event`: `string`; `params?`: `Record`\<`string`, `unknown`\>; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"analytics.track"`; \}

***

### Type Literal

\{ `grant`: `"every-page"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.ready"`; \}

***

### Type Literal

\{ `grant`: `"every-page"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.close"`; \}

***

### Type Literal

\{ `grant`: `"every-page"`; `guard`: (`p`) => \{ `enabled`: `boolean`; \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"app.interceptBack"`; \}

***

### Type Literal

\{ `grant`: `"shell"`; `guard`: (`p`) => `Partial`\<`Pick`\<[`ShellConfig`](../../interfaces/ShellConfig.md), `"header"` \| `"statusBar"` \| `"background"`\>\> \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"shell.set"`; \}

***

### Type Literal

\{ `grant`: `"backend"`; `guard`: (`p`) => \{ `data?`: `unknown`; `fn`: `string`; \} \| `null`; `kind`: `"request"`; `maxParamsBytes`: `16384`; `name`: `"backend.call"`; `timeoutMs`: `75000`; \}

***

### Type Literal

\{ `grant`: `"ads.rewarded"`; `guard`: (`p`) => \{ `placement`: `string`; \} \| `null`; `kind`: `"request"`; `maxParamsBytes`: `2048`; `name`: `"ads.showRewarded"`; `timeoutMs`: `120000`; \}

***

### Type Literal

\{ `grant`: `"game"`; `guard`: (`p`) => `object`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.ready"`; \}

***

### Type Literal

\{ `grant`: `"game"`; `guard`: () => `Record`\<`string`, `never`\>; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.start"`; \}

***

### Type Literal

\{ `grant`: `"game"`; `guard`: (`p`) => \{ `phase`: [`GamePhase`](../README.md#gamephase); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.phase"`; \}

***

### Type Literal

\{ `grant`: `"game"`; `guard`: (`p`) => \{ `rect`: [`GameRect`](../interfaces/GameRect.md); \} \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.layout"`; \}

***

### Type Literal

\{ `grant`: `"game"`; `guard`: (`p`) => [`GameOver`](../interfaces/GameOver.md) \| `null`; `kind`: `"notify"`; `maxParamsBytes`: `2048`; `name`: `"game.over"`; \}

#### grant

> `readonly` **grant**: `"game"` = `'game'`

#### guard

> `readonly` **guard**: (`p`) => [`GameOver`](../interfaces/GameOver.md) \| `null` = `guards.gameOver`

`game.over`, rebuilt from its declared fields only, since the score is what
gets submitted. The counts are required; `validator`, `stats` and
`telemetry` are optional, and a malformed one is dropped alone rather than
the result.

##### Parameters

###### p

`Record`\<`string`, `unknown`\>

##### Returns

[`GameOver`](../interfaces/GameOver.md) \| `null`

#### kind

> `readonly` **kind**: `"notify"` = `'notify'`

#### maxParamsBytes

> `readonly` **maxParamsBytes**: `2048` = `SMALL`

#### name

> `readonly` **name**: `"game.over"` = `'game.over'`

***

`undefined`
