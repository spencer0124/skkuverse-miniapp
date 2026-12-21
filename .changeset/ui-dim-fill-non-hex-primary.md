---
"@skkuverse/ui": patch
---

A `primary` seed that is not a hex colour, such as `rgb()` or a CSS variable, now gives a fill `Button` a pressed dim in that colour, as `withAlpha` returns it. Before, the dim colour was invalid CSS or black. Hex seeds give the same colours as before.
