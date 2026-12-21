---
"@skkuverse/ui": minor
---

Rendering `Dialog.Alert` or `Dialog.Confirm` without `onClose` is deprecated: without it, the dimmer, Escape and the back button cannot close the dialog. Each is now typed as `DialogComponent`, whose call without `onClose` is a `@deprecated` overload, so an editor strikes it through. Both calls still compile and behave as before.
