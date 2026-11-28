---
"@skkuverse/miniapp": minor
---

`./protocol` no longer exports `PROTOCOL_VERSION`, `MANIFEST_PATH`, `parseManifest` or the `Manifest` type. `window.skkuverse.protocol` still carries the envelope version, and `parseShellFields` with `mergeShell` and `DEFAULT_SHELL` still parse a shell. `./game` no longer exports `lockGlobals`, `installGuard` or `blocksEvent`: `bootGame` installs the page guard, and `installPageGuard` is the one export left of it. The package also stops shipping `dist/miniapp-sdk.global.js`, a script build that no exports entry listed.
