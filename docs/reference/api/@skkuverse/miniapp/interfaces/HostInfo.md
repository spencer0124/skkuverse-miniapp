---
title: "@skkuverse/miniapp HostInfo (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: HostInfo

The skkuverse miniapp SDK.

Every call is a method of a domain: `Haptic.impact()`, `Link.open()`,
`Share.open()`. A page awaits `App.ready()` once it has rendered, and every
other call throws a `MiniappError` until it resolves. A call the host does not
serve throws one too, with `not_declared` when the manifest does not name the
capability and `unsupported` when this app cannot serve it, and so does a call
outside the app. Each domain's `isSupported()` says which before a page draws
the button that makes the call.

`@skkuverse/miniapp/protocol` is the contract alone, `@skkuverse/miniapp/react`
the root component and hooks, `@skkuverse/miniapp/react/ui` the SDS-styled
components.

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
