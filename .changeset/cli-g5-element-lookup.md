---
"@skkuverse/miniapp-cli": patch
---

`check` no longer throws on a game page whose HTML holds a `<constructor>` element. G5 looked each element up in a plain object, so that name found the `Object` function every object inherits.
