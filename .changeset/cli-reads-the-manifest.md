---
"@skkuverse/miniapp-cli": minor
---

The CLI checks one kind of package. Every package lives under `apps/<id>`, `deploy.config.json` has one `apps` map, and the manifest, `public/skkuverse.json`, says what the package is: `check` parses it with `parseManifest` and reports each problem with its path under M1. `ship` derives the host, the headers and the folder the deploy runs from out of the manifest's `presentation` and `backend`. A package that keeps its presentation deploys to the same host with the same headers. A game whose `backend` is `http` also gets the origins it names in `connect-src`. `platformFiles` from `@skkuverse/miniapp-cli/platform` takes the manifest's `presentation` and `backend`, and `entryOf` and `hostFor` from `@skkuverse/miniapp-cli/config` no longer take a kind. `check --json` has no `kind` field, and `check` takes no `--kind`.

`deploy.config.json` refuses a `games` section and a `backend` field on an entry, which moved into the manifest. G1 and G3 are gone. B1 now follows `backend.kind` `pages`, and R4 holds the Pages project to the prefix of the presentation. S1 and O1 require the manifest, source and built, for every package, and M1 requires the built copy to match the source. S4 raises the SDK floor to 0.5.0.

New checks. C1 fails a page that calls an SDK domain whose capability its manifest does not declare, and C2 warns of a declared capability that nothing uses. The scan reads the source with the TypeScript parser and maps each domain to its capability through the method registry. B2 fails a page that imports `firebase`, `firebase/*` or `@firebase/*` when `backend.kind` is `firebase`. T1 to T3 fail, in the source and in every built script, an `eval` or `new Function`, code loaded from another origin, and a navigation or an `<iframe>` that names another origin. The spec says what each cannot see. The package now depends on `typescript`.

`new <id> --presentation game|shell [--backend firebase]` writes one template per presentation, with a manifest, tests and a page that calls `App.ready()` and the domains of the SDK. A game draws its own start and result screen. Every template passes `check` once it is installed and built.
