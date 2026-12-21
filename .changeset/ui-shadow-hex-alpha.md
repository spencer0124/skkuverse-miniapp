---
"@skkuverse/ui": patch
---

`toBoxShadow` and `useShadow` read the alpha of an `#RRGGBBAA` or `#RGBA` color and multiply the opacity into it, as they already do for `rgba()`. Before, they dropped the alpha byte and used the opacity alone, so a hex color with alpha, such as an 8-digit hex token from `@skkuverse/tokens`, shaded too strongly. A `#RRGGBB` or `rgba()` color gives the same shadow as before.
