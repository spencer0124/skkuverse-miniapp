---
title: "@skkuverse/ui DialogComponent (interface)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Interface: DialogComponent()\<P\>

`Dialog.Alert` or `Dialog.Confirm`. The dimmer, Escape and the back button close it through `onClose`.

## Type Parameters

### P

`P` *extends* [`DialogBaseProps`](DialogBaseProps.md)

## Call Signature

> **DialogComponent**(`props`): `Element`

`Dialog.Alert` or `Dialog.Confirm`. The dimmer, Escape and the back button close it through `onClose`.

### Parameters

#### props

`P` & `object`

### Returns

`Element`

## Call Signature

> **DialogComponent**(`props`): `Element`

### Parameters

#### props

`P`

### Returns

`Element`

### Deprecated

Pass `onClose`. Without it, the dimmer, Escape and the back button cannot close the dialog.
