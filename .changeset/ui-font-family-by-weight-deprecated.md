---
"@skkuverse/ui": patch
---

`fontFamilyByWeight` is deprecated. Every weight maps to `FONT_FAMILY`, so the table carries no information: set `fontFamily` to `FONT_STACK` and the weight with `fontWeightMap`. The export stays until a major release.
