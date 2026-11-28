---
title: "@skkuverse/miniapp/manifest parseManifest (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: parseManifest()

> **parseManifest**(`json`): \{ `$schema?`: `string`; `backend`: \{ `kind`: `"none"`; \} \| \{ `functions`: `string`[]; `kind`: `"firebase"`; \} \| \{ `kind`: `"pages"`; \} \| \{ `kind`: `"http"`; `origins`: `string`[]; \}; `capabilities`: (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`)[]; `id`: `string`; `presentation`: `"shell"`; `shell`: \{ `background`: `string`; `bar`: `"top"` \| `"bottom"` \| `"none"`; `header`: `"opaque"` \| `"overlay"`; `statusBar`: `"dark"` \| `"light"`; \}; \} \| \{ `$schema?`: `string`; `backend`: \{ `kind`: `"none"`; \} \| \{ `functions`: `string`[]; `kind`: `"firebase"`; \} \| \{ `kind`: `"pages"`; \} \| \{ `kind`: `"http"`; `origins`: `string`[]; \}; `capabilities`: (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`)[]; `id`: `string`; `presentation`: `"game"`; `shell?`: `undefined`; \}

The manifest in `json`, a value `JSON.parse` returned. Strict: a key this
version does not know is an error, so a misspelled key never passes as a
missing one.

## Parameters

### json

`unknown`

## Returns

\{ `$schema?`: `string`; `backend`: \{ `kind`: `"none"`; \} \| \{ `functions`: `string`[]; `kind`: `"firebase"`; \} \| \{ `kind`: `"pages"`; \} \| \{ `kind`: `"http"`; `origins`: `string`[]; \}; `capabilities`: (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`)[]; `id`: `string`; `presentation`: `"shell"`; `shell`: \{ `background`: `string`; `bar`: `"top"` \| `"bottom"` \| `"none"`; `header`: `"opaque"` \| `"overlay"`; `statusBar`: `"dark"` \| `"light"`; \}; \} \| \{ `$schema?`: `string`; `backend`: \{ `kind`: `"none"`; \} \| \{ `functions`: `string`[]; `kind`: `"firebase"`; \} \| \{ `kind`: `"pages"`; \} \| \{ `kind`: `"http"`; `origins`: `string`[]; \}; `capabilities`: (`"haptic"` \| `"link"` \| `"map"` \| `"miniapp"` \| `"share"` \| `"analytics"` \| `"shell"` \| `"backend"` \| `"ads.rewarded"` \| `"leaderboard"`)[]; `id`: `string`; `presentation`: `"game"`; `shell?`: `undefined`; \}

## Throws

with every issue found.
