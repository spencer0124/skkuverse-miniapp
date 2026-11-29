# @skkuverse/miniapp-contract

## 0.1.0

### Minor Changes

- db76348: New package. `miniapp-contract` opens each built package, a shell page or a game, in headless Chromium, under the headers `ship` deploys and with the app's host installed, and judges the runtime rules of the miniapp spec from what the page does: N1 to N4, N6, P1 and P2. It exits 0 when every package keeps them, 1 when one breaks a rule, and 2 when it could not judge.

  The runner reads each package's manifest, `public/skkuverse.json`, as `ship` does. The `presentation` picks the headers, the presentation the host announces and the rules that apply. A package with no manifest, or one that does not parse, exits 2. A game is held to N6 (N1 and N2 on a game), N4, P1 (every message the page posts is one the app accepts) and P2 (the page sends `app.ready`), and not to N3. `--json` prints one array in the shape of `miniapp-cli check --json`. A page stuck in a loop ends the run with exit 2 after 10 seconds.

  `miniapp-contract install` downloads the browser, and `miniapp-contract serve` serves a build the way a run does. `--dir <path> [--id <id>]` judges one built folder outside a repository. The package imports the `deploy.config.json` parser and the platform files from `@skkuverse/miniapp-cli`, so it needs the `@skkuverse/miniapp-cli` release published with it.

  It replaces `@skkuverse/game-contract`, which played a built game against happy-dom and is gone.

### Patch Changes

- Updated dependencies [db76348]
- Updated dependencies [db76348]
  - @skkuverse/miniapp-cli@0.3.0
  - @skkuverse/miniapp@0.5.0
