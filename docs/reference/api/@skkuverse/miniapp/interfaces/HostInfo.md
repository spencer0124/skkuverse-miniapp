---
title: "@skkuverse/miniapp HostInfo (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: HostInfo

## Properties

### capabilities

> **capabilities**: `Readonly`\<`Record`\<[`Capability`](../protocol/README.md#capability), [`CapabilityState`](../protocol/README.md#capabilitystate)\>\>

What the app says about each capability for this page. Every one is `unsupported` outside the app.

***

### inApp

> **inApp**: `boolean`

Inside the skkuverse app's WebView.

***

### protocol

> **protocol**: `number`

The app's protocol version; 0 outside the app.
