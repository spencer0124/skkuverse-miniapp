# @skkuverse/miniapp-cli

## 0.3.0

### Minor Changes

- db76348: The CLI checks one kind of package, and the manifest says which. This release is breaking.

  **One folder, one config map.** Every package lives under `apps/<id>`, and `deploy.config.json` has one `apps` map. `check --kind` and the `kind` field of `check --json` are gone. A `games` section or a `backend` field in `deploy.config.json` is refused, because both moved into the manifest. G1 and G3 are gone.

  **The manifest drives the rest.** `check` parses `public/skkuverse.json` with `parseManifest` and reports each problem with its path (M1). `ship` derives the host, the headers and the folder the deploy runs from the manifest's `presentation` and `backend`, so a package that keeps its presentation deploys to the same host with the same headers. A game whose `backend` is `http` gets its origins in `connect-src`. B1 follows `backend.kind` `pages`, R4 holds the Pages project to the prefix of the presentation, and S1 and O1 require the manifest, in the source and in `dist/`.

  **New checks.**

  - C1 fails a page that calls an SDK domain whose capability the manifest does not declare. C2 warns of a declared capability that nothing uses. The scan reads the source with the TypeScript parser and maps each domain to its capability through the method registry.
  - B2 fails a page that imports `firebase`, `firebase/*` or `@firebase/*` when `backend.kind` is `firebase`.
  - T1 to T3 fail, in the source and in every built script, `eval` or `new Function`, code loaded from another origin, and a navigation or an `<iframe>` to another origin.
  - S4 holds the installed `@skkuverse/miniapp` to 0.5.0 or later. A package scaffolded before that release is published fails S4 until it installs 0.5.0.
  - G2 no longer fails a game that names `window.__host`, which nothing defines.

  **Exports for tools.** `0.2.0` exported no module, only the `miniapp-cli` binary, so both entries below are new and nothing is removed. `@skkuverse/miniapp-cli/platform` exports the files `ship` writes (`CONTENT_SECURITY_POLICY`, `HEADERS_FILE`, `REDIRECTS_FILE`, `platformFiles` and the game's equivalents), and `platformFiles` takes the manifest's `presentation` and `backend`. `@skkuverse/miniapp-cli/config` exports the `deploy.config.json` parser, and `hostFor` takes the presentation as its third argument. An entry in `deploy.config.json` may list `operatorPaths` and `queryParams`, which `@skkuverse/miniapp-contract` reads.

  **Scaffolding.** `new <id> --presentation game|shell [--backend firebase]` replaces `new [--kind game] <id>`, and `--presentation` is required. It writes `apps/<id>` from one template per presentation, with a manifest, tests and a page that calls the SDK's domains. A shell page calls `App.ready()`, and a game boots through `bootGame` and draws its screens with `@skkuverse/miniapp/game/ui`. The templates take their versions from the workspace catalog, so a repository that scaffolds from them needs the catalog entries that the CLI README lists.

  **Known limit.** A repository that copies this repository's `overrides` entry `esbuild: 0.28.2` cannot build a template with the catalog's `vite: ^6.4.0`. Vite 6's default build target makes esbuild 0.28 stop with `Transforming destructuring to the configured target environment ... is not supported yet`. Leave the override out of that repository, or take vite 7 or later.

  The package depends on `@skkuverse/miniapp` for the manifest parser and the method registry, so it needs the 0.5.0 release published with it.

### Patch Changes

- Updated dependencies [db76348]
  - @skkuverse/miniapp@0.5.0

## 0.2.0

### Minor Changes

- ee199f2: `miniapp-cli check --json` prints every finding as a JSON array on stdout, one finding per line, with its rule, message, kind of package and a link to the spec section that defines the rule. Errors still go to stderr, so a script or an editor can read the result without parsing text.

## 0.1.0

### Minor Changes

- 1fb5432: First release. `@skkuverse/miniapp-cli` checks, scaffolds and ships miniapps and games. `@skkuverse/game-contract` plays a built game against the fake host and holds it to the protocol contract.

### Patch Changes

- 1007683: `check` ends an inline or remote `<script>` at an end tag that carries attributes, as a browser does, and no longer joins the text around a removed comment into a tag. `game-contract` drops every script happy-dom parses from the mounted body, instead of cutting them out of the markup by pattern.
- f778204: `check` holds every `<MiniappRoot>` outside a comment to R2 and R3, fails G2 for a game with no `src/` or one that never calls the `bootGame` it imports, and checks only the named packages' entries for R4. Every command looks up a `deploy.config.json` entry by its own id only, and refuses a Pages project outside its section's prefix (`miniapp-` or `game-`) or one two entries name. `game-contract` finds a built page's module script by its attributes with a relative `src`, sets each session's host and player itself whatever the caller exported, counts a `game.over` sent while a run was being started, sends the final `game.revive` even when no revive was offered, and lets page time pass while an entry module awaits a timer at its top level.
- Updated dependencies [0a41995]
- Updated dependencies [f4eb98c]
  - @skkuverse/miniapp@0.4.2
