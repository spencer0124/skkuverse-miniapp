---
title: "@skkuverse/miniapp/testing createFakeHost (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: createFakeHost()

> **createFakeHost**(`options?`): [`FakeHost`](../interfaces/FakeHost.md)

A stand-in for the app's host, for SDK and contract tests. It uses the scope's `window` (a browser, jsdom, or a
test's own stub) and its `document`, or a recording one where the scope has none.

It talks the app's wire: the page posts a JSON string to `window.ReactNativeWebView.postMessage`, the host parses it
with the app's `parseMessage`, and every answer, ack and event reaches the page as the JSON that
`window.skkuverse.receive` takes, which `hostDeliverScript` would deliver. Tests therefore cover the envelope, not
internal calls.

## Parameters

### options?

[`FakeHostOptions`](../interfaces/FakeHostOptions.md) = `{}`

## Returns

[`FakeHost`](../interfaces/FakeHost.md)
