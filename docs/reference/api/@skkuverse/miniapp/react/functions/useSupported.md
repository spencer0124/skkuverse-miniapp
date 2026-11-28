---
title: "@skkuverse/miniapp/react useSupported (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: useSupported()

> **useSupported**(`domain`): `boolean`

Whether a domain's calls work now: `useSupported(CampusMap)`. False until
`App.ready()` resolves, and the component renders again when it does. A
button that calls the domain must not be drawn otherwise.

## Parameters

### domain

#### isSupported

() => `boolean`

## Returns

`boolean`
