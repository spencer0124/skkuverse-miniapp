---
"@skkuverse/ui": patch
---

`SearchField` no longer shows the browser's own clear button beside its `hasClearButton` one. Chromium, and so Android's WebView, drew both while the field was focused and not empty. Without `hasClearButton` the field now has no clear button at all.
