---
title: "@skkuverse/miniapp MiniappError (class)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Class: MiniappError

Thrown by a call the host does not serve, that the page made too early or with params the method refuses, and by a request the host answers with an error, never acks or never answers.

## Extends

- `Error`

## Constructors

### Constructor

> **new MiniappError**(`error`): `MiniappError`

#### Parameters

##### error

[`ProtocolError`](../protocol/interfaces/ProtocolError.md)

#### Returns

`MiniappError`

#### Overrides

`Error.constructor`

## Properties

### code

> `readonly` **code**: [`ErrorCode`](../protocol/README.md#errorcode)

***

### data

> `readonly` **data**: `Readonly`\<`Record`\<`string`, `unknown`\>\> \| `undefined`
