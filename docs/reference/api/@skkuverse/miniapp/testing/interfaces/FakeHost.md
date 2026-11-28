---
title: "@skkuverse/miniapp/testing FakeHost (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: FakeHost

For tests, never for a page: a fake game host built on the app's real
bootstrap, the protocol contract every game keeps, and the pinned bound
points of the ranked games.

## Properties

### installed

> `readonly` **installed**: `boolean`

***

### log

> `readonly` **log**: readonly [`ContractEntry`](../README.md#contractentry)[]

Everything sent both ways, in order: what the contract assertions read.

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

### cssVar()

> **cssVar**(`name`): `string` \| `undefined`

A CSS variable as the bootstrap set it on `<html>`, such as `--sv-inset-top`.

#### Parameters

##### name

`string`

#### Returns

`string` \| `undefined`

***

### dispose()

> **dispose**(): `void`

Cancel a delayed install, a delayed `game.init` and any answer still on its way.

#### Returns

`void`

***

### flush()

> **flush**(): `Promise`\<`void`\>

Let pending deliveries (the automatic `game.init`) run.

#### Returns

`Promise`\<`void`\>

***

### init()

> **init**(`init?`): `void`

#### Parameters

##### init?

`Partial`\<[`GameInit`](../../protocol/interfaces/GameInit.md)\>

#### Returns

`void`

***

### install()

> **install**(): `void`

Become the host: define `window.ReactNativeWebView`, which records what
the page posts, and run the app's real `hostBootstrapScript`, which
defines `window.skkuverse` and the CSS variables. Call it before or after
the page boots: after is the late host the page must wait for. With a
`hostDelayMs`, the host appears that long after this call, and with
`Infinity` it never does.

#### Returns

`void`

***

### methods()

> **methods**(): `string`[]

The method of each page message, `'cancel'` for a cancellation and `'?'` for one that does not parse.

#### Returns

`string`[]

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

### pause()

> **pause**(): `void`

#### Returns

`void`

***

### reset()

> **reset**(): `void`

#### Returns

`void`

***

### resetHandlers()

> **resetHandlers**(): `void`

Drop every `use()` override. What `failureModes` named at creation stays.

#### Returns

`void`

***

### restart()

> **restart**(): `void`

#### Returns

`void`

***

### resume()

> **resume**(): `void`

#### Returns

`void`

***

### send()

> **send**\<`E`\>(`event`, `data`): `void`

Deliver an event, as `hostDeliverScript` would, or hold it until the page
sends `app.ready`, which is when the app delivers what it held.

#### Type Parameters

##### E

`E` *extends* keyof [`HostEvents`](../../protocol/interfaces/HostEvents.md)

#### Parameters

##### event

`E`

##### data

[`HostEvents`](../../protocol/interfaces/HostEvents.md)\[`E`\]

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

### sound()

> **sound**(`on`): `void`

#### Parameters

##### on

`boolean`

#### Returns

`void`

***

### use()

> **use**(`overrides`, `options?`): `void`

Change what the host does to request methods, on top of `failureModes`. The
newest override of a method wins. With `once`, an override answers the next
request to its method only. A method the host does not grant yet joins the
grants if the host is not installed, and throws if it is, because the
bootstrap froze them.

#### Parameters

##### overrides

[`FailureModes`](../README.md#failuremodes)

##### options?

###### once?

`boolean`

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
