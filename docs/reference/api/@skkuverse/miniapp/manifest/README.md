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

### LocalizedText

> **LocalizedText** = `z.infer`\<*typeof* `localizedText`\>

***

### Manifest

> **Manifest** = `z.infer`\<*typeof* [`manifestSchema`](#manifestschema)\>

***

### ShellManifest

> **ShellManifest** = `Extract`\<[`Manifest`](#manifest), \{ `presentation`: `"shell"`; \}\>

## Variables

### manifestSchema

> `const` **manifestSchema**: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `$schema`: `ZodOptional`\<`ZodString`\>; `backend`: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `kind`: `ZodLiteral`\<`"none"`\>; \}, `$strict`\>, `ZodObject`\<\{ `functions`: `ZodArray`\<`ZodString`\>; `kind`: `ZodLiteral`\<`"firebase"`\>; \}, `$strict`\>, `ZodObject`\<\{ `kind`: `ZodLiteral`\<`"pages"`\>; \}, `$strict`\>, `ZodObject`\<\{ `kind`: `ZodLiteral`\<`"http"`\>; `origins`: `ZodArray`\<`ZodString`\>; \}, `$strict`\>\], `"kind"`\>; `capabilities`: `ZodArray`\<`ZodEnum`\<\{ `ads.rewarded`: `"ads.rewarded"`; `analytics`: `"analytics"`; `backend`: `"backend"`; `haptic`: `"haptic"`; `link`: `"link"`; `map`: `"map"`; `miniapp`: `"miniapp"`; `share`: `"share"`; `shell`: `"shell"`; \}\>\>; `game`: `ZodOptional`\<`ZodNever`\>; `id`: `ZodString`; `presentation`: `ZodLiteral`\<`"shell"`\>; `shell`: `ZodObject`\<\{ `background`: `ZodString`; `bar`: `ZodEnum`\<\{ `bottom`: `"bottom"`; `none`: `"none"`; `top`: `"top"`; \}\>; `header`: `ZodEnum`\<\{ `opaque`: `"opaque"`; `overlay`: `"overlay"`; \}\>; `statusBar`: `ZodEnum`\<\{ `dark`: `"dark"`; `light`: `"light"`; \}\>; \}, `$strict`\>; \}, `$strict`\>, `ZodObject`\<\{ `$schema`: `ZodOptional`\<`ZodString`\>; `backend`: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `kind`: `ZodLiteral`\<`"none"`\>; \}, `$strict`\>, `ZodObject`\<\{ `functions`: `ZodArray`\<`ZodString`\>; `kind`: `ZodLiteral`\<`"firebase"`\>; \}, `$strict`\>, `ZodObject`\<\{ `kind`: `ZodLiteral`\<`"pages"`\>; \}, `$strict`\>, `ZodObject`\<\{ `kind`: `ZodLiteral`\<`"http"`\>; `origins`: `ZodArray`\<`ZodString`\>; \}, `$strict`\>\], `"kind"`\>; `capabilities`: `ZodArray`\<`ZodEnum`\<\{ `ads.rewarded`: `"ads.rewarded"`; `analytics`: `"analytics"`; `backend`: `"backend"`; `haptic`: `"haptic"`; `link`: `"link"`; `map`: `"map"`; `miniapp`: `"miniapp"`; `share`: `"share"`; `shell`: `"shell"`; \}\>\>; `game`: `ZodObject`\<\{ `background`: `ZodString`; `details`: `ZodOptional`\<`ZodArray`\<`ZodObject`\<\{ `hideIfZero`: `ZodOptional`\<...\>; `label`: `ZodObject`\<..., ...\>; `stat`: `ZodString`; `value`: `ZodDiscriminatedUnion`\<..., ...\>; \}, `$strict`\>\>\>; `emoji`: `ZodString`; `headline`: `ZodObject`\<\{ `byHit`: `ZodOptional`\<`ZodPreprocess`\<`ZodRecord`\<..., ...\>, `unknown`\>\>; `default`: `ZodObject`\<\{ `en`: `ZodOptional`\<...\>; `ko`: `ZodString`; `zh`: `ZodOptional`\<...\>; \}, `$strict`\>; \}, `$strict`\>; `keyboard`: `ZodBoolean`; `overlay`: `ZodDiscriminatedUnion`\<\[`ZodObject`\<\{ `anchor`: `ZodLiteral`\<...\>; `controls`: `ZodOptional`\<...\>; `hint`: `ZodOptional`\<...\>; `pauseCard`: `ZodOptional`\<...\>; `showBest`: `ZodBoolean`; `stageTitle`: `ZodOptional`\<...\>; `startPrompt`: `ZodOptional`\<...\>; `subtitle`: `ZodObject`\<..., ...\>; \}, `$strict`\>, `ZodObject`\<\{ `anchor`: `ZodLiteral`\<...\>; `controls`: `ZodOptional`\<...\>; `hint`: `ZodOptional`\<...\>; `pauseCard`: `ZodOptional`\<...\>; `showBest`: `ZodBoolean`; `stageTitle`: `ZodOptional`\<...\>; `startPrompt`: `ZodOptional`\<...\>; `subtitle`: `ZodObject`\<..., ...\>; \}, `$strict`\>, `ZodObject`\<\{ `anchor`: `ZodLiteral`\<...\>; `controls`: `ZodOptional`\<...\>; `hint`: `ZodOptional`\<...\>; `pauseCard`: `ZodOptional`\<...\>; `ratio`: `ZodNumber`; `showBest`: `ZodBoolean`; `stageTitle`: `ZodOptional`\<...\>; `startPrompt`: `ZodOptional`\<...\>; `subtitle`: `ZodObject`\<..., ...\>; \}, `$strict`\>, `ZodObject`\<\{ `anchor`: `ZodLiteral`\<...\>; `controls`: `ZodOptional`\<...\>; `height`: `ZodNumber`; `hint`: `ZodOptional`\<...\>; `offset`: `ZodNumber`; `pauseCard`: `ZodOptional`\<...\>; `showBest`: `ZodBoolean`; `stageTitle`: `ZodOptional`\<...\>; `startPrompt`: `ZodOptional`\<...\>; `subtitle`: `ZodObject`\<..., ...\>; \}, `$strict`\>\], `"anchor"`\>; `palette`: `ZodObject`\<\{ `ink`: `ZodString`; `pauseFill`: `ZodString`; `pauseSoftInk`: `ZodOptional`\<`ZodString`\>; `promptInk`: `ZodOptional`\<`ZodString`\>; `softInk`: `ZodString`; \}, `$strict`\>; `pauses`: `ZodBoolean`; `score`: `ZodObject`\<\{ `format`: `ZodEnum`\<\{ `number`: `"number"`; `time_ms`: `"time_ms"`; \}\>; `order`: `ZodEnum`\<\{ `asc`: `"asc"`; `desc`: `"desc"`; \}\>; `unit`: `ZodOptional`\<`ZodObject`\<\{ `en`: ...; `ko`: ...; `zh`: ...; \}, `$strict`\>\>; \}, `$strict`\>; `scrim`: `ZodString`; `sound`: `ZodBoolean`; `title`: `ZodObject`\<\{ `en`: `ZodOptional`\<`ZodString`\>; `ko`: `ZodString`; `zh`: `ZodOptional`\<`ZodString`\>; \}, `$strict`\>; \}, `$strict`\>; `id`: `ZodString`; `presentation`: `ZodLiteral`\<`"game"`\>; `shell`: `ZodOptional`\<`ZodNever`\>; \}, `$strict`\>\], `"presentation"`\>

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
