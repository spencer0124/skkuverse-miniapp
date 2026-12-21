---
"@skkuverse/ui": patch
---

`Dialog.Alert` and `Dialog.Confirm` call the `onEntered` and `onExited` they were last rendered with. Before, they called the ones passed when `open` last changed, so a callback replaced during the transition was skipped.
