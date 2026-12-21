---
"@skkuverse/miniapp-cli": patch
---

`check` fails an inline `<script type="importmap">` under H1. A browser blocks an inline import map under the page CSP as it blocks any inline script, so the page's imports failed to resolve at run time while `check` passed it.
