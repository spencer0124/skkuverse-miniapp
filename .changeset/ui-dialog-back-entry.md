---
"@skkuverse/ui": patch
---

`Dialog.Alert` and `Dialog.Confirm` hold one history entry for the back button while open. Before, each re-render with a new `onClose` pushed another entry, StrictMode pushed two, and closing the dialog any other way left its entry behind, so the next back press did nothing visible. The entry now comes off when the dialog closes or unmounts, unless the page has pushed over it, and back calls the `onClose` the dialog was last rendered with. An entry left by an earlier page load never counts as the dialog's own, so after a reload the first back closes the dialog. A dialog that takes its entry off closes no other dialog, whether that dialog's entry is right below or under a page entry.
