---
"@skkuverse/miniapp": minor
---

New entry `@skkuverse/miniapp/manifest`: the v3 manifest as a zod schema, `parseManifest` (strict: an unknown key fails, and one `ManifestError` lists every issue with its path), the `Capability` union and `ID_PATTERN`. A manifest declares a `presentation` (`shell` or `game`), the `capabilities` the host may grant, a `backend` (`none`, `firebase`, `pages` or `http`) and the block its presentation needs. `schema/skkuverse.schema.json` is the same schema as JSON Schema 2020-12, published as `@skkuverse/miniapp/schema/skkuverse.schema.json`. `./manifest` is the only entry that imports `zod`; `.`, `./protocol`, `./game` and `./testing` still import no package, and nothing reads the new schema yet.
