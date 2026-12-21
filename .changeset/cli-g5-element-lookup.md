---
"@skkuverse/miniapp-cli": patch
---

`check` no longer throws on a game page whose HTML holds a `<constructor>` element. G5 looked each element up in a plain object, so that name found the `Object` function every object inherits.

G5 reads what an element in a game page may load from the game headers that `ship` writes, so the check follows the policy in `./platform`. Two messages are more exact: a blocked `<iframe>`, `<frame>`, `<object>` or `<embed>` names its own directive, and an icon `<link>` off the game's origin says it may also be inlined as data.
