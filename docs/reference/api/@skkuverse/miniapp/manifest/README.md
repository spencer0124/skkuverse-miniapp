---
title: "@skkuverse/miniapp/manifest"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# @skkuverse/miniapp/manifest

## Classes

- [ManifestError](classes/ManifestError.md)

## Interfaces

- [ManifestIssue](interfaces/ManifestIssue.md)

## Type Aliases

### Backend

> **Backend** = `z.infer`\<*typeof* `backendSchema`\>

***

### GameManifest

> **GameManifest** = `Extract`\<[`Manifest`](#manifest), \{ `presentation`: `"game"`; \}\>

***

### Manifest

> **Manifest** = `z.infer`\<*typeof* [`manifestSchema`](#manifestschema)\>

***

### ShellManifest

> **ShellManifest** = `Extract`\<[`Manifest`](#manifest), \{ `presentation`: `"shell"`; \}\>

## Variables

### manifestSchema

> `const` **manifestSchema**: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `$schema`: `ZodOptional`\<`ZodString`\>; `backend`: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `kind`: `ZodLiteral`\<`"none"`\>; \}, `$strict`\>, `ZodObject`\<\{ `functions`: `ZodArray`\<`ZodString`\>; `kind`: `ZodLiteral`\<`"firebase"`\>; \}, `$strict`\>, `ZodObject`\<\{ `kind`: `ZodLiteral`\<`"pages"`\>; \}, `$strict`\>, `ZodObject`\<\{ `kind`: `ZodLiteral`\<`"http"`\>; `origins`: `ZodArray`\<`ZodString`\>; \}, `$strict`\>\], `"kind"`\>; `capabilities`: `ZodArray`\<`ZodEnum`\<\{ `ads.rewarded`: `"ads.rewarded"`; `analytics`: `"analytics"`; `backend`: `"backend"`; `haptic`: `"haptic"`; `leaderboard`: `"leaderboard"`; `link`: `"link"`; `map`: `"map"`; `miniapp`: `"miniapp"`; `share`: `"share"`; `shell`: `"shell"`; \}\>\>; `id`: `ZodString`; `presentation`: `ZodLiteral`\<`"shell"`\>; `shell`: `ZodObject`\<\{ `background`: `ZodString`; `bar`: `ZodEnum`\<\{ `bottom`: `"bottom"`; `none`: `"none"`; `top`: `"top"`; \}\>; `header`: `ZodEnum`\<\{ `opaque`: `"opaque"`; `overlay`: `"overlay"`; \}\>; `statusBar`: `ZodEnum`\<\{ `dark`: `"dark"`; `light`: `"light"`; \}\>; \}, `$strict`\>; \}, `$strict`\>, `ZodObject`\<\{ `$schema`: `ZodOptional`\<`ZodString`\>; `backend`: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `kind`: `ZodLiteral`\<`"none"`\>; \}, `$strict`\>, `ZodObject`\<\{ `functions`: `ZodArray`\<`ZodString`\>; `kind`: `ZodLiteral`\<`"firebase"`\>; \}, `$strict`\>, `ZodObject`\<\{ `kind`: `ZodLiteral`\<`"pages"`\>; \}, `$strict`\>, `ZodObject`\<\{ `kind`: `ZodLiteral`\<`"http"`\>; `origins`: `ZodArray`\<`ZodString`\>; \}, `$strict`\>\], `"kind"`\>; `capabilities`: `ZodArray`\<`ZodEnum`\<\{ `ads.rewarded`: `"ads.rewarded"`; `analytics`: `"analytics"`; `backend`: `"backend"`; `haptic`: `"haptic"`; `leaderboard`: `"leaderboard"`; `link`: `"link"`; `map`: `"map"`; `miniapp`: `"miniapp"`; `share`: `"share"`; `shell`: `"shell"`; \}\>\>; `id`: `ZodString`; `presentation`: `ZodLiteral`\<`"game"`\>; `shell`: `ZodOptional`\<`ZodNever`\>; \}, `$strict`\>\], `"presentation"`\>

The manifest as a zod schema. `parseManifest` is the reader that reports
every problem in one error.

## Functions

- [parseManifest](functions/parseManifest.md)

## References

### CAPABILITIES

Re-exports [CAPABILITIES](../protocol/README.md#capabilities)

***

### Capability

Re-exports [Capability](../protocol/README.md#capability)

***

### ID\_PATTERN

Re-exports [ID_PATTERN](../protocol/README.md#id_pattern)

***

### Presentation

Re-exports [Presentation](../protocol/README.md#presentation)
