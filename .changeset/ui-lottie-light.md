---
"@skkuverse/ui": patch
---

`Toast`'s `lottie` prop plays its animation with `lottie-web`'s light player, which has no expressions engine. `lottie-react` and the full `lottie-web` player are gone. The full player evaluates an expression with `eval`, so any page that built `@skkuverse/ui` failed T1 of `miniapp-cli check`, and an animation with an expression did not render under the page CSP. An expression in an animation is now ignored, and its property keeps its keyframed value.

The player still loads on demand, in a chunk about half the size of the old one. A page that never renders a `Toast` with `lottie` no longer emits that chunk at all.
