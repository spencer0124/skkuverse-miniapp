---
title: "@skkuverse/miniapp/protocol Ack (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: Ack

The app took request `id` and has started on it: it parsed, the page is granted the method, and its params passed
the guard. It is not an answer. A request the app refuses gets a response with the error and no ack.

## Properties

### ack

> **ack**: `object`

#### id

> **id**: `string`
