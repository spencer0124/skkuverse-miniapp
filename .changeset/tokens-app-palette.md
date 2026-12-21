---
"@skkuverse/tokens": minor
---

The package takes its values from copies of the skkuverse app's token files, which are hash-locked and checked in CI, and a test pins every exported name. Every name stays. `SdsColors` gains `whiteOpacity900`, and `SdsSpacing`, `SdsRadius`, `CssSpacing` and `CssRadius` gain the app's numbered steps (`x1`, `r1` and so on). `SdsColors` now holds the app's light values, which fixes drift: `grey50`, `grey100`, `grey200`, `grey300`, `grey700`, `blue50`, `blue200`, `blue500`, `red50`, `green50`, `yellow50` and `greyBackground` change, and the `greyOpacity*`, `scrim` and `scrimGlass` values are the same colors written as 8-digit hex. `SdsRadius.full` and `CssRadius.full` change from 20 to the app's 9999, so a pill is round at any height.
