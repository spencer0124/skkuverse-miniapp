---
title: "@skkuverse/miniapp/testing CallableError (class)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Class: CallableError

Thrown by a `backend.call` handler to fail the call. The page's `Backend.call` rejects with a `MiniappError` whose
`code` is `backend` and whose `data.code` is `code`, as the app reports a callable's own error code, such as
Firebase's `permission-denied`.

## Extends

- `Error`

## Constructors

### Constructor

> **new CallableError**(`code`, `message?`): `CallableError`

#### Parameters

##### code

`string`

##### message?

`string` = `code`

#### Returns

`CallableError`

#### Overrides

`Error.constructor`

## Properties

### code

> `readonly` **code**: `string`
