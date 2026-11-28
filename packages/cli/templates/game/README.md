# __ID__

What this game is, in one or two sentences.

```sh
pnpm --filter ./apps/__ID__ dev        # → http://localhost:5173
pnpm --filter ./apps/__ID__ test
pnpm check __ID__                      # after a build
pnpm contract __ID__                   # after a build: the game protocol contract
pnpm ship __ID__ --preview
```

## How it reaches the app

`public/skkuverse.json` is the manifest. It says the page is a `game` page, which
capabilities the app may grant it, and its backend. The page draws every screen,
the start screen and the result included, and the app draws only its bar with the
close button.

The page boots through `bootGame` from `@skkuverse/miniapp/game` (spec G2) and
calls the SDK's domains, such as `Haptic`, for everything else. Each domain it
calls needs its capability in the manifest, and `check` reads both together (C1
and C2). It calls `App.ready()` once the first screen is drawn. It ships no
headers of its own: `ship` writes the game headers (G4).

`src/report.ts` is where a finished run leaves the page, and `src/best.ts` keeps the best score.

## Deployment

`pnpm ship __ID__` from a clean `main`. The Pages project (`game-__ID__`) and the
host (`__ID__.game.skkuverse.com`) come from the root `deploy.config.json` and the
manifest. To list the game in the app, ask the platform maintainers to register it.
