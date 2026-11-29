---
"@skkuverse/miniapp-contract": minor
"@skkuverse/miniapp-cli": patch
---

`miniapp-contract` judges a game as well as a shell page, and `@skkuverse/game-contract` is gone. The runner reads each package's manifest from `dist/skkuverse.json` or `public/skkuverse.json` and serves the page under the headers of its presentation and backend. A package with no manifest, or one that does not parse, exits 2. It holds a game to N6 (N1 and N2 on a game), N4, and two rules the old game runner carried over, P1 (every message the page posts is one the app accepts) and P2 (a game sends `app.ready`). It does not hold a game to N3. `--json` prints one array in the shape of `miniapp-cli check --json`, with no `kind` field. A page stuck in a loop now ends the run with exit 2 after 10 seconds instead of hanging it. In `@skkuverse/miniapp-cli/config`, `hostFor` takes the presentation as a required third argument.
