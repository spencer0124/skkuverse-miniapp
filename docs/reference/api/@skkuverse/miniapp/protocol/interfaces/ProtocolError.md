---
title: "@skkuverse/miniapp/protocol ProtocolError (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: ProtocolError

## Properties

### code

> **code**: [`ErrorCode`](../README.md#errorcode)

***

### data?

> `optional` **data?**: `Readonly`\<`Record`\<`string`, `unknown`\>\>

What the code alone does not say, such as `{ code }`, the backend's own error code.

***

### message

> **message**: `string`
