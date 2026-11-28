---
title: "@skkuverse/miniapp/manifest ManifestError (class)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Class: ManifestError

Every problem `parseManifest` found, not only the first.

## Extends

- `Error`

## Constructors

### Constructor

> **new ManifestError**(`issues`): `ManifestError`

#### Parameters

##### issues

readonly [`ManifestIssue`](../interfaces/ManifestIssue.md)[]

#### Returns

`ManifestError`

#### Overrides

`Error.constructor`

## Properties

### issues

> `readonly` **issues**: readonly [`ManifestIssue`](../interfaces/ManifestIssue.md)[]
