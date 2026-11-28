---
title: CI and Branch Protection
type: explanation
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-28
audience: public
---

# CI and branch protection

> What checks a change before it reaches `main` and npm, which repository settings back those checks, and what nothing checks yet. Read it before you change a workflow, a ruleset or the release path.

## Context

This repository is public and publishes <!-- docs-gen:begin package-count -->seven<!-- docs-gen:end package-count --> npm packages that every skkuverse miniapp imports or builds with. One person maintains it. So the guards have two jobs. They stop a mistake before it reaches npm, and they keep a stranger's pull request, or a compromised dependency, from reaching a token that can write.

`main` is the only long-lived branch. Every change reaches it through a pull request, from a short-lived branch such as `feat/<topic>` or from a fork. A pull request that builds on another one can target that one's branch, and it moves to `main` when its parent merges. No workflow publishes to npm. A maintainer publishes from a local checkout of `main`.

## Structure

```text
 pull request, any base ───┐
 push to main ─────────────┴──▶ ci.yml: build, test (node floor), ci / *
          │                          + CodeQL
          │                          + owner-gate.yml: gate (pull requests to main)
          ▼
 main ruleset: required checks, merge commit only, threads resolved
          │
          ▼
 maintainer's terminal: node scripts/publish.mjs ──▶ npm

 daily: drift.yml compares the live rulesets with .github/rulesets/
```

### Workflows

| Workflow | Runs on | Token | Secret | Does |
| --- | --- | --- | --- | --- |
| [`ci.yml`](../../.github/workflows/ci.yml) | Every pull request, and pushes to `main` | `contents: read` | None | Jobs `build`, <!-- docs-gen:begin node-floor form=job -->`test (node 22.13.0)`<!-- docs-gen:end node-floor --> and `ci`, below |
| [`claude.yml`](../../.github/workflows/claude.yml) | An issue or pull request comment that mentions `@claude` from an owner, member or collaborator | `contents: read`, `pull-requests: write`, `issues: write`, `actions: read` | `CLAUDE_CODE_OAUTH_TOKEN`, in the `claude` environment | Answers in the thread, read-only |
| [`drift.yml`](../../.github/workflows/drift.yml) | Daily, on dispatch, and on pull requests that change `.github/rulesets/` or the workflow | `contents: read` | None | Job `rulesets`, which fails when a live ruleset differs from its file, below |
| [`owner-gate.yml`](../../.github/workflows/owner-gate.yml) | Pull requests to `main` (`pull_request_target`) | `contents`, `pull-requests`, `issues` and `actions`, all `read` | None | Job `gate`, which fails when a listed file changed without an owner's approval of the current head |
| [`pages.yml`](../../.github/workflows/pages.yml) | Pushes to `main`, and on dispatch | `build`: `contents: read`, `pages: read`. `deploy`: `pages: write`, `id-token: write` | None | Job `build` builds the docs site and its `llms.txt` and uploads the artifact, then job `deploy` publishes it in the `github-pages` environment |

`ci.yml` has these jobs:

- `build` runs [`scripts/check-ci.sh`](../../scripts/check-ci.sh), which `pnpm check:ci` also runs. The steps, in order, are <!-- docs-gen:begin ci-steps -->`install`, `build`, `typecheck`, `test`, `lint`, `lint-md`, `knip` and `owner-gate`<!-- docs-gen:end ci-steps -->. `install` is `pnpm install --frozen-lockfile`, `lint` is publint, and are-the-types-wrong on the <!-- docs-gen:begin typed-package-count -->five<!-- docs-gen:end typed-package-count --> packages that ship types, and `owner-gate` plays the owner gate's decision script through recorded pull request histories against a fake `gh`. `--skip <step>` leaves one step out, for a local run that cannot wait for the tests. CI never passes it.
- <!-- docs-gen:begin node-floor form=job -->`test (node 22.13.0)`<!-- docs-gen:end node-floor --> runs `pnpm test` on Node <!-- docs-gen:begin node-floor -->22.13.0<!-- docs-gen:end node-floor --> and the npm it bundles. That is the lowest Node any package's `engines.node` admits, so the game contract's installed-package test runs with the oldest npm a user can have.
- `ci` calls [`checks.yml`](../../.github/workflows/checks.yml), a copy of skkuverse/.github's `checks.yml` at <!-- docs-gen:begin checks-version -->v1.0.1<!-- docs-gen:end checks-version -->, with the files it reads from that repository in [`.github/checks/`](../../.github/checks). Its node toolchain runs `npm ci`, which a pnpm workspace cannot, so this repository passes `toolchain: none` and `check-cmd: "exit 0"`. `ci / check` therefore checks out the code and runs nothing else. `ci / workflows` runs actionlint and zizmor over `.github/`, after checking each downloaded archive against a pinned sha256. zizmor runs online, so it also checks that each pinned commit belongs to its action and matches its version comment. `ci / dependency-review` fails a pull request that adds a dependency with a known vulnerability of high severity or worse. `ci / gate` passes only when each of the other three succeeded or was skipped.

The `test` step also holds the docs to the code. [`doc-code.test.mjs`](../../packages/repo-checks/test/doc-code.test.mjs) compiles every TypeScript example in the docs against the built packages. [`docs-fresh.test.mjs`](../../packages/repo-checks/test/docs-fresh.test.mjs) fails with "Docs are out of date" when a value that `pnpm docs:gen` writes from the code differs from the committed one.

### Rulesets

Each ruleset is recorded in [`.github/rulesets/`](../../.github/rulesets) as `<name>.json`. The file holds what `gh api repos/<owner>/<repo>/rulesets/<id>` returns, without `id`, `node_id`, `created_at`, `updated_at`, `_links` and `current_user_can_bypass`.

<!-- docs-gen:begin rulesets-table -->

| Ruleset | Applies to | Rules |
| --- | --- | --- |
| `main` | `main` | No deletion, no force push. A pull request is required, merged with a merge commit only, with every review thread resolved. It needs no approving review. Required checks are `build`, `ci / gate`, `GitGuardian Security Checks`, `CodeRabbit`, `gate` and `test (node 22.13.0)`, and the branch must be up to date with `main`. CodeQL results gate the merge: an error alert, or a security alert of high severity or worse. Nobody bypasses it |
| `owner-updates` | `main` | Blocks every update. The repository admin role bypasses it, so only an admin merges into `main` |
| `release-tags` | Tags matching `refs/tags/@skkuverse/**` | No update, no deletion. Nobody bypasses it, so a tag it matches never moves |

<!-- docs-gen:end rulesets-table -->

The `rulesets` job of [`drift.yml`](../../.github/workflows/drift.yml) runs [`compare.sh`](../../.github/rulesets/compare.sh) with the workflow's read-only token. That token gets no `bypass_actors`, so the job compares every field except the bypass lists. An admin compares those too:

```sh
bash .github/rulesets/compare.sh <owner>/<repo> --keep-bypass
```

After changing a ruleset, an admin writes the live rulesets into the files with `--write` and commits them. [`retired/`](../../.github/rulesets/retired) holds the `creation-window` and `dev` rulesets as they were before their deletion on 2026-11-14. `creation-window` blocked creating any branch but `dependabot/**`, and `dev` protected the old `dev` branch. Nothing reads that folder.

### Repository settings

- **Actions.** Every action must be pinned to a full commit SHA. The default workflow token is read-only and cannot approve pull requests. A pull request from any external contributor waits for a maintainer to approve its workflow runs.
- **Code scanning.** CodeQL default setup scans the JavaScript and TypeScript code and the workflows, on each pull request and weekly.
- **Secrets.** Secret scanning is on, with push protection. The repository holds no Actions secret of its own. The one secret lives in the `claude` environment, which admits only `main`.
- **Vulnerabilities.** Private vulnerability reporting is on ([SECURITY.md](../../SECURITY.md)). Dependabot alerts and Dependabot security updates are on.
- **Branches.** GitHub deletes a pull request's branch when the pull request merges (`delete_branch_on_merge`).
- **Owners.** `.github/CODEOWNERS` names the maintainer for every path. The `main` ruleset requires no approving review, so the required checks, the owner gate's `gate` among them, and the resolved threads are what gate a merge.

### The owner gate

A pull request to `main` that changes a file listed in [`.github/owner-gate-paths`](../../.github/owner-gate-paths) needs the approval of a login listed in [`.github/owner-gate-owners`](../../.github/owner-gate-owners). An owner approves by adding the `owner-approved` label, and the approval covers the head the pull request had at that moment. `gate` is a required check on `main`, so such a pull request cannot merge before the approval.

The list holds three groups: the gate itself (the list, the owners file, `.github/owner-gate/` and `owner-gate.yml`), the Claude Code settings files, which can switch an agent's guards off, and `scripts/publish.mjs`, the one script the maintainer runs outside a container with the npm login. Every other workflow, `scripts/check-ci.sh`, `pnpm-workspace.yaml` and the changeset config are off it, so they merge on the required checks and the resolved review threads alone.

[`owner-gate.yml`](../../.github/workflows/owner-gate.yml) runs its `gate` job when a pull request is opened, edited, reopened, labeled or unlabeled, and on each push to it. The job runs [`gate.sh`](../../.github/owner-gate/gate.sh), which judges the head its check attaches to from the pull request's current state:

- If the pull request changes no listed file, the check passes.
- Otherwise the latest `owner-approved` label event must be an add by a listed login.
- The run that GitHub started for that label event must record the head the label was added at. The record is the run's name, which GitHub writes from the event payload. No API edits a run name.
- The compare from that approved head to the current head must be a fast-forward that changes no listed file.

So a push that changes a listed file after the approval fails every later run, and so does a force-push that drops the approved head. Nothing removes the label. To approve a new head, the owner removes the label and adds it again. A pull request that targets another pull request's branch gets its first `gate` run once it targets `main`.

The workflow runs on `pull_request_target`, so GitHub runs the definition from `main`, and the pull request cannot change the check that judges it. A change to the gate takes effect only after it merges into `main`. The job checks out `main`, runs only `main`'s copy of the script and holds a read-only token. A pull request's changed copy of the script never runs there, so CI's `build` job runs the script's cases, and a change to the script is tested before it reaches `main`.

The gate has three known limits. The approved head is the head GitHub had when it applied the label, so a push that lands just before the click is approved with it. A merge of `main` into the pull request that brings in a listed file fails the check until the owner approves again. A compare that lists 300 files or more fails the check, because GitHub lists no more.

## Supply chain

- **Release age.** An install takes no release younger than `minimumReleaseAge` in `pnpm-workspace.yaml`. `@skkuverse/*` is excluded, so a release of these packages installs as soon as it is published. Dependabot's version updates for actions wait the same period, set by `cooldown` in `.github/dependabot.yml`.
- **Install scripts.** pnpm runs a dependency's install script only when `allowBuilds` names it. Only `esbuild` is named.
- **Advisories.** `overrides` in `pnpm-workspace.yaml` holds `esbuild`, `katex` and `re2js` on fixed releases, each with the advisory it closes and the condition for removing it.
- **Dependabot.** Action pins get one grouped pull request a month into `main`. npm gets security updates only, which GitHub opens against `main`. Dependencies are otherwise bumped by hand, with a changeset when a published package changes.
- **Unused code.** knip fails CI on a file nothing imports, or a dependency nothing uses or nothing declares. `knip.json` turns off the duplicate and namespace-member rules, and the export and type rules in every package but `packages/miniapp`, where an export no file imports fails too.
- **Audit.** `pnpm audit` is not a CI step. Dependency review covers what a pull request adds, and Dependabot alerts cover what is already in the lockfile.

## Releases

Releases go through [Changesets](https://github.com/changesets/changesets), all from a local checkout. A maintainer runs `pnpm changeset version` on a `chore/version-packages` branch cut from `main` and opens it as the Version Packages pull request, which the owner merges. Then a maintainer runs `node scripts/publish.mjs` from `main`. The script packs each package with pnpm, which rewrites `workspace:` ranges, and publishes every version npm does not have yet with npm.

Publishing stays with a person for two reasons. npm trusted publishing rejects this repository's OIDC tokens ([npm/cli#9969](https://github.com/npm/cli/issues/9969)). Without it, `npm publish` needs an interactive two-factor login. The steps are in [release-packages](../how-to/release-packages.md).

## What CI does not check

- **The token files.** The <!-- docs-gen:begin token-files form=count -->four<!-- docs-gen:end token-files --> files <!-- docs-gen:begin token-files form=list -->`colors`, `radius`, `spacing` and `typography`<!-- docs-gen:end token-files --> in `packages/tokens/src` are copies of skkuverse-app's token files. Nothing compares them, so a change in the app reaches here only when someone copies it.
- **The bypass lists in CI.** The `rulesets` job cannot read `bypass_actors`, so only an admin's `compare.sh --keep-bypass` run checks who bypasses a ruleset.

## Rationale and trade-offs

**A fork's pull request runs the same CI as the maintainer's.** No job in `ci.yml` holds a secret and its token only reads. So the checks need no second, trusted path, and a contributor sees the same failures the maintainer would. The cost is that CI cannot run anything that needs a credential, which is one reason publishing is local.

**The secret sits behind four locks.** An issue comment runs in this repository's context even on a fork's pull request. So `claude.yml` checks the commenter's association on the job, keeps the token in an environment that admits only `main`, gives Claude the job's own read-only token and no `id-token` permission, and blocks every tool that writes or pushes. A prompt injection in a pull request can make Claude say something, but it cannot make Claude push.

**`main` is the only long-lived branch.** Work used to land on `dev` and reach `main` in one release pull request, so a change met `main`'s required checks only at release time, together with everything else since the last release. Now each change meets them in its own pull request. Creating a branch here needs write access, so deleting `creation-window` lets the maintainer's branches in and nobody else's.

**CI runs on every pull request, whatever its base.** A pull request stacked on another one's branch gets the same checks before its parent merges. A push to `main` runs CI once more on the merged tree, so `main` carries its own result, and the README's badge shows that result.

**The drift job reads with the workflow token.** A stored token with administration read would let the job compare the bypass lists too. It was rejected, because it would be the repository's first Actions secret, only so a scheduled job could see what the admin's `--keep-bypass` run already checks.

**`pull_request_target` is used once, and it runs no pull request code.** The trigger runs the base repository's definition with the base repository's token, so a workflow that checks out and runs a pull request's code under it hands that code the token. The owner gate checks out only `main`, and its token can only read. The gate needs the trigger because no pull request can start a run of it with a forged name, so the run name can hold the approval. A comment by `github-actions[bot]` was rejected as the record, because any workflow a writer pushes to a branch, and the `@claude` job, post as that bot. zizmor flags the trigger, and the workflow records why it is suppressed.

**The checks workflow is a copy, not a call.** The organization's repositories are not reachable from here, and a workflow in this repository cannot call a workflow in a repository it cannot reach. So `checks.yml` and the two files it reads live here, at the <!-- docs-gen:begin checks-version -->v1.0.1<!-- docs-gen:end checks-version --> content. `ci.yml` calls it by path, so the required check is still named `ci / gate`. Updating the copy is a manual edit.

**The docs conventions run from this clone alone.** `packages/repo-checks/vendor/lint_conventions.py` is a copy of the public skkuverse-server file, and `conventions.test.mjs` runs it inside `pnpm test`. It used to run from a clone of a private repository that only a maintainer's machine could read. Now a contributor, or an LLM agent, that clones this repository runs the same check as CI.

**The token files have no check yet.** Comparing them needs skkuverse-app's token files at a pinned commit. The app repository is public, so a test can read them, but none does yet.

## Related

- [CONTRIBUTING.md](../../CONTRIBUTING.md): how changes flow, and the checks to run before an invited pull request
- [SECURITY.md](../../SECURITY.md): how to report a vulnerability
- [release-packages](../how-to/release-packages.md): the release steps
- [0001-sdk-distribution](../decisions/0001-sdk-distribution.md): why the packages are on npm and why publishing is local
