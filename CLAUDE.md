# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Documentation

Documents follow the Diátaxis structure (`docs/how-to|reference|explanation|decisions`). **Before writing or editing any document, read `docs/README.md`**, which is the index and holds the writing rules. `pnpm lint:md` runs markdownlint with the rules in `.markdownlint.jsonc`, and `docs/_template.md` is the frontmatter skeleton. Both are edited here. Everything under `docs/`, plus `README.md` and this file, is English. Korean is allowed in product copy, which carries a `conventions:allow-korean` marker on its line, and in the ADRs in `docs/decisions/`, which are Korean decision cards and start from `docs/decisions/_template.md`. No other file cites an ADR: state the fact instead (`adr` step of `pnpm check:ci`).

## What this repository is

The shared code every skkuverse miniapp imports, and the tools that check and ship one, published to public npm:

- `packages/tokens` → `@skkuverse/tokens`. <!-- docs-gen:begin token-files form=count cap=1 -->Four<!-- docs-gen:end token-files --> files (<!-- docs-gen:begin token-files form=list -->`colors`, `radius`, `spacing` and `typography`<!-- docs-gen:end token-files -->) adapt copies of skkuverse-app's token files (`packages/shared/src/tokens/` there), which sit in `packages/tokens/src/sds/` and are hash-locked in `.contracts.lock.json`. Never edit a file in `sds/`: change the value in the app, then run `python3 exported/sync_contracts.py pull --repo miniapp` in the umbrella repo `skkuverse`. `pnpm test` pins every name the package has published, so an app rename fails here before a release. `css.ts` is local.
- `packages/ui` → `@skkuverse/ui`, the web port of the SKKU Design System.
- `packages/miniapp` → `@skkuverse/miniapp`.
  - `src/protocol/` is **the contract with the app**. It has no DOM, no React and no dependencies. skkuverse-app imports it, and skkuverse-server keeps a tested copy of the manifest parser.
  - `src/sdk/` and `src/transport.ts` are the page-side SDK.
  - `src/game/` is `./game`: `bootGame`, which installs the page guard, sends `app.ready` and turns `app.visibility` and `app.back` into callbacks, and `installPageGuard`. A game speaks no protocol of its own: the page draws every screen and the app draws only its bar.
  - `src/game/ui/` is `./game/ui`: the start, pause, result and rewarded-offer screens a game page draws, in plain DOM. `css.ts` writes their stylesheet from the tokens into `dist/game/ui/style.css` at build, because the game headers allow no inline `<style>`.
  - `src/manifest/` is `./manifest`: the zod schema of the v3 manifest, `parseManifest`, `ID_PATTERN` and the `Capability` union. It is the only entry that imports a package, `zod`. `schema/skkuverse.schema.json` is generated from it.
  - `src/testing/` is `./testing`: the fake host, the protocol contract and the bound fixtures (`fixtures/bounds.json`, also published on its own).
  - `src/react/` holds `MiniappRoot` and the hooks. It must never import `@skkuverse/ui`.
  - `src/react/ui/` holds the SDS-styled components.
- `packages/cli` → `@skkuverse/miniapp-cli`: `check`, `new` and `ship`. `src/check.ts` enforces the file-based `checked` rules of `docs/reference/miniapp-spec.md` (not N1 to N4), and `templates/` holds what `new` scaffolds. It ships as built JavaScript, with the templates beside it.
- `packages/miniapp-contract` → `@skkuverse/miniapp-contract`: loads a built package, shell page or game, in Chromium under its presentation's production headers and enforces the runtime rules of the spec that `check` cannot see (N1 to N4, N6, P1 and P2). Its rules live in `src/rules.ts` (`CONTRACT_RULES`).

Read `docs/explanation/architecture.md` for how these meet the app's mini-app shell and the server registry.

## Commands

```bash
pnpm install
pnpm build          # tsup, every package (turbo)
pnpm typecheck
pnpm test           # vitest in miniapp, miniapp-contract and ui, node --test in cli
pnpm lint           # publint per package, and are-the-types-wrong for the libraries
pnpm lint:md        # markdownlint
pnpm knip           # files nothing imports, dependencies nothing uses, imports of packages no manifest lists, and unused exports in packages/miniapp
pnpm check:ci       # scripts/check-ci.sh: every step of CI's build job, in order; --skip <step> leaves one out
pnpm --filter repo-checks test   # the repository checks, including the docs conventions (frontmatter, language, folder names) and the docs drift check
pnpm docs:gen       # rewrite every generated part of the docs and the API reference; run it after changing code a doc states
```

`pnpm check:ci` runs these steps, in this order: <!-- docs-gen:begin ci-steps -->`install`, `build`, `typecheck`, `test`, `lint`, `lint-md`, `knip`, `contracts` and `adr`<!-- docs-gen:end ci-steps -->.

## Constraints

- **The JSON Schema is generated, and `pnpm test` fails when it is stale.** Change `src/manifest/`, run `pnpm --filter @skkuverse/miniapp schema:gen`, and commit the file. `schema:check` runs the same test without writing.
- **The protocol is shared with the app.** Adding a method means an entry in `protocol/methods.ts`, a call on a domain in `sdk/`, and a handler in skkuverse-app. See `docs/how-to/add-a-bridge-method.md`. Anything that grants value must be verified by a server, never trusted from a message.
- **Every SDK call goes through one gate.** `notify` and `request` in `transport.ts` are the only senders, and they throw a `MiniappError` before any message leaves the page: `not_ready` until `App.ready()` resolves, `not_declared` or `unsupported` for a call the host does not grant (outside the app too), `invalid_params` for params over the limit, unserializable or refused by the guard. A domain adds no check and no browser fallback. Each domain has an `isSupported()` that means callable now (`isCallable`): false until `App.ready()` resolves, then the capability state, and a page checks it before it draws the button. `useSupported` follows it through `onReadyChange`, and `MiniappRoot` calls `App.ready()` after it mounts. The hooks throw outside `MiniappRoot`, on purpose.
- **Entry boundaries are tested.** `./protocol`, `./game`, `./game/ui`, `./testing` and `.` import no package, `./manifest` imports `zod` and nothing else, and `./react` never reaches `@skkuverse/ui`. `test/entry-boundaries.test.ts` walks each entry's import graph, so a stray import fails CI.
- **Releases go through Changesets, locally.** Every user-visible change carries a `.changeset/*.md`. No workflow versions or publishes. The Version Packages PR is `pnpm changeset version` on `chore/version-packages` cut from `origin/main`, and the owner merges it. Publishing is a human running `node scripts/publish.mjs` from `main`, because npm trusted publishing rejects this repository's OIDC tokens (npm/cli#9969). An agent cannot publish: npm needs an interactive two-factor login. See `docs/how-to/release-packages.md`.
- **Ship order across repositories.** An SDK change ships before the app handles it. The app's OTA with a new shell ships before miniapps that depend on it are merged to production, or the installed app shows them the browser gate.
- **Comments** follow pstack's Comment Sicko keep list as shipped, with no repository additions.
- **Branches.** Work on `feat/<topic>` cut from `origin/main` and open a PR into `main`, which is merge-only. There is no `dev`. Never put a Claude session link or `Claude-Session:` trailer in commits or PRs.
