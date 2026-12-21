---
"@skkuverse/miniapp-cli": patch
---

`check` reads the SDK domain behind each method namespace from `SDK_DOMAINS` in `@skkuverse/miniapp/protocol` for C1 and C2, instead of capitalizing the namespace with `map` as its one exception. A namespace with no domain there now fails instead of being guessed.
