---
title: "@skkuverse/miniapp/testing/firebase FirebaseEmulatorOptions (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: FirebaseEmulatorOptions

## Properties

### host?

> `optional` **host?**: `string`

Defaults to `127.0.0.1`.

***

### port?

> `optional` **port?**: `number`

The Functions emulator's port. Defaults to 5001.

***

### projectId

> **projectId**: `string`

The emulator's project id. A `demo-` id needs no login and no real project.

***

### region

> **region**: `string`

The region the functions are deployed to, such as `us-central1`.
