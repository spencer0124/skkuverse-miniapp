---
title: Distribute The Miniapp SDK And SDS As Public npm Packages
type: adr
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-28
audience: public
---

# ADR 0001 — Distribute the miniapp SDK and SDS as public npm packages

> Six miniapps each carried their own copy of the design system and the bridge contract. They now import three packages from this repository instead, published to public npm.

## Status

accepted (2026-09-25)

## Context

By the sixth miniapp, every repository carried `packages/{tokens,ui,bridge}` plus an
`apps/webview/src/bridge.ts` of helpers. The copies came from `skkuverse-web`, which holds
hash-checked copies of the app's files, but the miniapps' copies were checked by nothing:

- `bridge/src/types.ts` had already split. Three miniapps lacked `appUrl`, and
  `skkuverse-web` lacked both `appUrl` and `web:action`.
- `bridge.ts` existed in four different subsets: map helpers, link helpers, haptics with a
  vibration fallback, or nothing at all.
- The upcoming work (rewarded ads, sign-in, launch tokens) would have multiplied the
  helpers across every repository.

The miniapp repositories are separate Cloudflare Pages projects, most of them private, and
the build must install without credentials.

## Decision

**One repository, `skkuverse/skkuverse-miniapp`, publishes three packages to public npm:**

| Package | Holds |
| --- | --- |
| `@skkuverse/tokens` | Design tokens. The four token files are hash-checked copies of the app's, and `css.ts` adapts them for the browser |
| `@skkuverse/ui` | The web port of the SKKU Design System: providers and components |
| `@skkuverse/miniapp` | The bridge protocol (`/protocol`), the SDK (`.`), and React bindings (`/react`) |

- **The bridge protocol's source of truth moves here.** `packages/miniapp/src/protocol/`
  has no DOM, React or dependencies, and the app and skkuverse-server import it from
  npm rather than copying it. Since 0.2.0 the miniapp channel has its own envelope,
  with requests, responses and events. skkuverse-web keeps the older
  `@skkuverse/bridge` messages on the app's generic `/webview` screen.
- **Built, not raw source.** Each package ships ESM plus declarations built by tsup. Raw
  TypeScript in `node_modules` gets type-checked under every consumer's compiler flags,
  because `skipLibCheck` skips only `.d.ts` files.
- **Public.** Nothing here is secret: all of it ends up in a browser. Public npm lets
  Cloudflare Pages install with no token, which matches the umbrella's no-credentials
  principle from its ADR 0002.
- **Released by Changesets.** Merging to `main` opens a "Version Packages" PR. Merging that
  publishes through npm trusted publishing, so no npm token is stored anywhere. Both steps
  are local now; see the amendments below.

### Relation to the hosted SDK in the app's ADR 0006

The app's ADR 0006 decision 3 plans a hosted `<script src=".../miniapp-sdk/vN.js">`, so
that old app builds can be shimmed without third-party miniapps rebuilding. That still
holds, and this decision narrows it. **The contract is the wire protocol and the capability
handshake, not a module.** First-party miniapps, which we rebuild ourselves, bundle
`@skkuverse/miniapp` from npm. The hosted script for third parties is built from the same
source: `packages/miniapp` already emits `dist/miniapp-sdk.global.js`, not yet served anywhere.

## Consequences

- ✅ A miniapp's bridge and design code is a dependency line. The scaffold loses `packages/`.
- ✅ Contract drift between miniapps becomes version skew, which is visible in each
  `package.json` and harmless while the protocol changes additively.
- ⚠️ A fix reaches a miniapp only when that miniapp bumps its dependency and redeploys.
  Accepted: every miniapp is rebuilt by us, and the protocol rules make an old SDK against a
  new app safe.
- ⚠️ Publishing needs a one-time manual setup: the npm org, the first publish, and the trusted
  publisher per package.

## Alternatives considered

**GitHub Packages.** Rejected because installs need a token even for public packages, which
means a secret in every Cloudflare Pages project.

**Git dependencies pinned to tags.** Rejected. No registry is needed, but pnpm builds a git
dependency on install, lockfiles pin commits instead of immutable artifacts, and a private
repository would still need a token.

**Keep copying, add the miniapps to the contracts manifest.** Rejected. It would catch drift
in `types.ts` but not in the helpers, and it keeps a design system's worth of files in every
repository.

## Amendment 2026-09-26: publishing is local for now

Trusted publishing from CI does not work for this repository. GitHub gives repositories created after 2026-07-15 an immutable OIDC `sub` claim (`repo:owner@id/repo@id`). npm's token exchange does not match that claim yet and answers `package not found` ([npm/cli#9969](https://github.com/npm/cli/issues/9969)). The repository cannot opt out of the immutable claim.

Until npm fixes it, `release.yml` only opens the Version Packages PR. A maintainer then publishes from a local checkout with `scripts/publish.mjs`, which uses npm's web two-factor login. The trusted publishers stay configured, so restoring CI publishing is one line in the workflow. See [release-packages](../how-to/release-packages.md).

## Amendment 2026-11-10: versioning is local too

`release.yml` is removed. `main` requires status checks, and a PR that a workflow opens with its own `GITHUB_TOKEN` starts no workflows, so the Version Packages PR could never merge. A branch ruleset also keeps workflows from creating `changeset-release/main`. A maintainer now runs `pnpm changeset version` on `dev`, commits it, merges `dev → main` through a PR and publishes from `main` with `scripts/publish.mjs`. Restoring CI publishing, once npm fixes the claim, means a new workflow that does not open PRs. See [release-packages](../how-to/release-packages.md).

## Amendment 2026-11-14: versioning on a branch off `main`

`dev` is retired. Every change now reaches `main` through its own pull request, so the version commit has no `dev` to land on. A maintainer runs `pnpm changeset version` on a `chore/version-packages` branch cut from `main` and opens it as the Version Packages pull request, which the owner merges. Publishing is unchanged: a maintainer runs `scripts/publish.mjs` from `main`. See [release-packages](../how-to/release-packages.md).

## Amendment 2026-11-28: the global script build is removed

`packages/miniapp` no longer emits `dist/miniapp-sdk.global.js`. Nothing served it and nothing loaded it, and the exports map never listed it. When the hosted script of the app's ADR 0006 is built, it gets a build of its own then.

## Related

- [protocol](../reference/protocol.md) — the messages, the shell manifest, and the viewport
