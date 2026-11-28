---
"@skkuverse/miniapp-cli": patch
---

`check` rule G2 no longer fails a game source that names `window.__host`. Nothing defines that global any more, so a page that reads it gets `undefined`. G2 still fails a page that reaches `window.ReactNativeWebView` or `window.skkuverse` itself, or that does not boot through `bootGame`.
