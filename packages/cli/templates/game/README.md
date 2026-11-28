# __ID__

What this game is, in one or two sentences.

```sh
pnpm --filter ./games/__ID__ dev       # → http://localhost:5173
pnpm check __ID__                      # after a build
pnpm contract __ID__                   # after a build: the game protocol contract
pnpm ship __ID__ --preview
```

## How it reaches the app

The page boots through `bootGame` from `@skkuverse/miniapp/game` (spec G2), which
tells it when it is hidden and when the player pressed back. The page draws every
screen: the start, pause and result screens come from
`@skkuverse/miniapp/game/ui`, and the app draws only its bar. The pause and result
screens draw Leave only while the app can close the page (`App.canClose()`), and
`onReady` redraws them when a slow app connects. It has no backend (G3)
and ships no headers of its own: `ship` writes the game headers (G4).

## Deployment

`pnpm ship __ID__` from a clean `main`. The Pages project (`game-__ID__`) and
the host (`__ID__.game.skkuverse.com`) are in the root `deploy.config.json`
under `games`. To list the game in the app, ask the platform maintainers to
register it.
