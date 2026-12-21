---
"@skkuverse/ui": minor
---

Add `FONT_STACK`, `WantedSans, system-ui, sans-serif`, and set it as the `font-family` of every component. Before, each component named `WantedSans` alone, so a page that loaded no WantedSans fell back to the browser's default serif face unless it declared an `@font-face` of its own. `FONT_FAMILY` is still the bare family name, for a page that declares the face.
