# @skkuverse/ui

## 0.1.3

### Patch Changes

- 3056b98: `Toast`'s `lottie` prop plays its animation with `lottie-web`'s light player, which has no expressions engine. `lottie-react` and the full `lottie-web` player are gone. The full player evaluates an expression with `eval`, so any page that built `@skkuverse/ui` failed T1 of `miniapp-cli check`, and an animation with an expression did not render under the page CSP. An expression in an animation is now ignored, and its property keeps its keyframed value.

  The player still loads on demand, in a chunk about half the size of the old one. A page that never renders a `Toast` with `lottie` no longer emits that chunk at all.

## 0.1.2

### Patch Changes

- f4eb98c: Point the repository metadata at skkuverse/skkuverse-miniapp.
- Updated dependencies [f4eb98c]
  - @skkuverse/tokens@0.1.1

## 0.1.1

### Patch Changes

- 61ba9f0: `BottomCTA`, `BottomSheet` and `Toast` keep clear of the app's UI and the home indicator through `--sv-inset-*`, the variables the skkuverse app injects, and fall back to `env(safe-area-inset-*)` outside it. `env()` alone reads zero on recent Android WebViews and ignores the app's bottom bar.
