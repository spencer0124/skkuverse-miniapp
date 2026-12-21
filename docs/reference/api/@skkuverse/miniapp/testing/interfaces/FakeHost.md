---
title: "@skkuverse/miniapp/testing FakeHost (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: FakeHost

## Properties

### grants

> `readonly` **grants**: readonly `object`[]

Every grant the host issued, in order. The host records a grant here before it answers `granted: true`, and keeps
it when the page cancelled after the ad started, so it is what a backend would check a `rewardId` against.

***

### installed

> `readonly` **installed**: `boolean`

***

### leaderboardOpen

> `readonly` **leaderboardOpen**: `boolean`

Whether the ranking screen is open: the page opened it with `leaderboard.open`. While it is, the host has told the
page `app.visibility { visible: false }`.

***

### log

> `readonly` **log**: readonly [`ContractEntry`](../README.md#contractentry)[]

Everything sent both ways, in order, each with the JSON that crossed: what the contract assertions read.

***

### messages

> `readonly` **messages**: readonly ([`PageMessage`](../../protocol/README.md#pagemessage) \| `null`)[]

What the page posted, parsed (`null` for a message that does not parse).

## Methods

### back()

> **back**(): `boolean`

The player pressed Android's back button. True when the page intercepts it, so it hears `app.back`; false when the host did its default.

#### Returns

`boolean`

***

### closeLeaderboard()

> **closeLeaderboard**(): `void`

The player closes the ranking and comes back: the page hears `app.visibility { visible: true }`. Does nothing when it is not open.

#### Returns

`void`

***

### cssVar()

> **cssVar**(`name`): `string` \| `undefined`

A CSS variable as the host set it on `<html>`, such as `--sv-inset-top`.

#### Parameters

##### name

`string`

#### Returns

`string` \| `undefined`

***

### dispose()

> **dispose**(): `void`

Cancel a delayed install and any answer still on its way.

#### Returns

`void`

***

### fail()

> **fail**(`failures`, `options?`): `void`

Change what the host does to request methods, on top of `failures`. The newest override of a method wins. With
`once`, an override answers the next request to its method only.

#### Parameters

##### failures

[`FakeFailures`](../README.md#fakefailures)

##### options?

###### once?

`boolean`

#### Returns

`void`

***

### flush()

> **flush**(): `Promise`\<`void`\>

Let pending deliveries (the answer to a request) run.

#### Returns

`Promise`\<`void`\>

***

### install()

> **install**(): `void`

Become the host: define `window.ReactNativeWebView`, which records what the page posts, and `window.skkuverse`
with the viewport's CSS variables, as the app's `hostBootstrapScript` does. It makes the same definitions by a
call instead of running that script, so the host also runs under a CSP with no `unsafe-eval`. Call it before or
after the page boots: after is the late host the page must wait for. With a `hostDelayMs`, the host appears that
long after this call, and with `Infinity` it never does.

#### Returns

`void`

***

### methods()

> **methods**(): `string`[]

The method of each page message, `'cancel'` for a cancellation and `'?'` for one that does not parse.

#### Returns

`string`[]

***

### onLog()

> **onLog**(`callback`): () => `void`

Called for each entry as it joins `log`, in either direction: a page message as it arrives, and an event when the
host delivers it, so one it held until `app.ready` comes then. An error a callback throws does not stop delivery or
the other callbacks: it is thrown again from a microtask. Returns the unsubscribe function.

#### Parameters

##### callback

(`entry`) => `void`

#### Returns

() => `void`

***

### onMessage()

> **onMessage**(`callback`): () => `void`

Called for each page message as it arrives. Returns the unsubscribe function.

#### Parameters

##### callback

(`message`, `raw`) => `void`

#### Returns

() => `void`

***

### resetFailures()

> **resetFailures**(): `void`

Drop every `fail()` override. What `failures` named at creation stays.

#### Returns

`void`

***

### send()

> **send**\<`E`\>(`event`, `data`): `void`

Deliver an event, the way the app does, as the JSON `window.skkuverse.receive` takes, or hold it until the page
sends `app.ready`, which is when the app delivers what it held.

#### Type Parameters

##### E

`E` *extends* keyof [`PageHostEvents`](../../protocol/interfaces/PageHostEvents.md)

#### Parameters

##### event

`E`

##### data

[`PageHostEvents`](../../protocol/interfaces/PageHostEvents.md)\[`E`\]

#### Returns

`void`

***

### setViewport()

> **setViewport**(`viewport`): `void`

Change the viewport, as the app does on a rotation or a shell change.

#### Parameters

##### viewport

[`Viewport`](../../protocol/interfaces/Viewport.md)

#### Returns

`void`

***

### visibility()

> **visibility**(`visible`): `void`

The page was hidden or shown again.

#### Parameters

##### visible

`boolean`

#### Returns

`void`
