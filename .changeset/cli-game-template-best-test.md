---
"@skkuverse/miniapp-cli": patch
---

The game that `new --presentation game` scaffolds tests its best score against a `localStorage` that fails, in both of its tests. The first test relied on Node having no `localStorage`, so it failed on its second run wherever storage persists, such as Node with `--localstorage-file`.
