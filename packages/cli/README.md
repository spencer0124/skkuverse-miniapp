# @skkuverse/miniapp-cli

[![npm](https://img.shields.io/npm/v/@skkuverse/miniapp-cli?logo=npm)](https://www.npmjs.com/package/@skkuverse/miniapp-cli) [![Apache-2.0 License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/spencer0124/skkuverse-miniapp/blob/main/LICENSE)

Checks a skkuverse miniapp or game against the
[miniapp spec](https://github.com/spencer0124/skkuverse-miniapp/blob/main/docs/reference/miniapp-spec.md),
scaffolds new ones, and deploys them to Cloudflare Pages. Every package is one kind: its
manifest, `public/skkuverse.json`, says whether it is a `shell` page or a `game`, what the
host may grant it and which backend it has, and `check` reads the rest from there.

## Features

- **`check` before you ship.** Holds each package to the file-based rules of the spec and names a broken rule by its ID, such as `S2`, and exits 1 when one breaks.
- **Reads the source, not only the files.** Compares the SDK domains the page calls with the capabilities its manifest declares, so a call the app would refuse fails before the package ships (C1), and catches a page that evaluates a string, loads code from another origin or navigates off its origin (T1 to T3).
- **`new` scaffolds a package.** Writes `apps/<id>` from the template of a shell page or a game, with an optional Firebase backend.
- **`ship` builds, checks and deploys.** Runs the repository's `wrangler pages deploy` with the host and headers the manifest implies, and a production deploy needs a clean `main` that matches `origin/main`.
- **Machine-readable findings.** `check --json` prints one JSON array, a finding to a line, for CI or an LLM agent.

## Install

It needs <!-- docs-gen:begin engines package=cli -->Node 22.13 or later<!-- docs-gen:end engines -->.

```sh
pnpm add -Dw @skkuverse/miniapp-cli
pnpm exec miniapp-cli check
```

## Commands

The CLI works on a repository with a `deploy.config.json` at its root and one entry in its
`apps` map for each package under `apps/`. It finds the repository by walking up from the
working directory. Every command also takes `--root <path>`.

<!-- docs-gen:begin cli-commands -->

| Command | What it does |
| --- | --- |
| `miniapp-cli check [<id>...] [--json]` | Check every package under `apps/`, or the ones named. |
| `miniapp-cli check --dir <path> --id <id> [--json]` | Check a package outside `apps/`. |
| `miniapp-cli new <id> --presentation game\|shell [--backend firebase]` | Scaffold `apps/<id>` from the template of a presentation. |
| `miniapp-cli ship <id> [--preview]` | Build, check and deploy. |

<!-- docs-gen:end cli-commands -->

`check` exits 1 when a package breaks a rule. `ship` runs the repository's `wrangler pages deploy`, and a production deploy needs a clean `main` that matches `origin/main`. The host, the headers and the folder the deploy runs from follow from the manifest's `presentation` and `backend`, so an entry in `deploy.config.json` names a Pages project, and an exception to the host rule, and nothing else a manifest says.

`check` also reads the page's source, with the TypeScript parser. It compares the SDK domains the source calls with the capabilities the manifest declares, so a call the host would refuse fails before the package ships (C1), and a capability nothing uses is a warning (C2). It fails a page that imports the Firebase SDK when the backend is `firebase` (B2), and a page, source or built, that evaluates a string, loads code from another origin or navigates off its origin (T1 to T3). The spec says what each of these cannot see.

The spec marks each rule `checked` or `review`. A `checked` rule is enforced by this CLI or
by `@skkuverse/miniapp-contract`, which runs N1 to N4, N6, P1 and P2 in a browser. `src/check.ts` holds the
CLI's rules and `packages/miniapp-contract/src/rules.ts` the contract runner's.
`test/spec-coverage.test.ts` fails when the spec and the two disagree about which rules are
checked, when a checked rule has no test in either package, or when either links a rule to
a heading the spec does not define it under.

## Read the findings as JSON

`--json` makes `check` print one JSON array on stdout, a finding to a line, and nothing
else. The array is `[]` when nothing is wrong. The exit code is the one `check` gives without
the flag, 1 when any finding has the level `error`. An error such as an unknown package goes
to stderr, leaves stdout empty and exits 1. `new` and `ship` refuse `--json`.

```sh
pnpm exec miniapp-cli check club --json
```

```json
[
  {"id":"club","rule":"S2","level":"error","message":"package.json does not depend on react","spec":"docs/reference/miniapp-spec.md#package"}
]
```

| Field | Value |
| --- | --- |
| `id` | The package the finding is about, which is its folder under `apps/`. With `--dir`, the `--id` you gave. |
| `rule` | The rule ID, such as `S2`. |
| `level` | `error` fails the check. `warn` is an exception the spec allows, such as a host exception with a reason (R4). |
| `message` | What is wrong, as the check prints it without `--json`. |
| `spec` | The heading of the spec that defines the rule, as a path in the [skkuverse-miniapp repository](https://github.com/spencer0124/skkuverse-miniapp) and an anchor. The row with the `rule` ID is in that section's table. |

## What `new` and `ship` need from the repository

`new` and `ship` expect the repository to be a pnpm workspace laid out like this:

- `pnpm-workspace.yaml` lists `apps/*` as packages. `pnpm install` then links a new package,
  and `ship` builds it with `pnpm --filter ./apps/<id>`.
- The same file has a `catalog` entry for every dependency that the
  [shell template](https://github.com/spencer0124/skkuverse-miniapp/blob/main/packages/cli/templates/shell/package.json)
  and the [game template](https://github.com/spencer0124/skkuverse-miniapp/blob/main/packages/cli/templates/game/package.json)
  take as `catalog:`, `vitest` for their tests among them.
- With pnpm 11, the same file allows esbuild's install script, which vite brings in:
  `allowBuilds: { esbuild: true }`. Without it, `pnpm install` stops with
  `ERR_PNPM_IGNORED_BUILDS` after `new`.
- The root has a `tsconfig.base.json`, which the `tsconfig.json` of each template extends.
- For `ship`, the root has `wrangler` installed, so that `node_modules/.bin/wrangler`
  exists, and wrangler can deploy to the Pages projects that `deploy.config.json` names.
  Every command refuses a `deploy.config.json` that names one project twice, that still
  has a `games` section, or that gives an entry a `backend` field: both moved into the
  manifest. `check` holds a package's Pages project to `miniapp-` for a shell page and
  `game-` for a game (R4).

The README that `new` writes runs `pnpm check`, `pnpm ship` and, in a game,
`pnpm contract`. Define them as scripts in the root `package.json`, such as
`"check": "miniapp-cli check"` and `"contract": "miniapp-contract"`. A scaffolded package has a
`test` script that runs vitest, and its page calls the domains of `@skkuverse/miniapp`, so
the package needs the SDK release that has them.
