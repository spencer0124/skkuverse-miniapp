---
"@skkuverse/miniapp": minor
---

The manifest is thin: `id`, `presentation`, `capabilities` and `backend`, plus a `shell` block when `presentation` is `shell`. `presentation` picks only the bar the app draws. `shell` is the full bar, set by the `shell` block, and `game` is a transparent bar with the close button and nothing else. The page draws every other screen, so a `game` manifest has no block of its own and `GameManifest` is the common fields alone. A `game` manifest that carries a `game` key or a `shell` key fails, and so does a `shell` manifest that carries a `game` key. A manifest holds no name or icon. `schema/skkuverse.schema.json` is the same rules as JSON Schema 2020-12.
