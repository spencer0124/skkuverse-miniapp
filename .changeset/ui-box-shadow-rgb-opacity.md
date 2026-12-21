---
"@skkuverse/ui": patch
---

`toBoxShadow`, and so `Shadow` and `useShadow`, apply the shadow's opacity to an `rgb()` or `rgba()` colour: it multiplies into the colour's alpha. Before, the opacity was ignored for any colour that was not hex. Hex colours give the same shadow as before.
