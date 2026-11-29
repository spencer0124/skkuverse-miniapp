# Wave run example

A playable runner game on `@skkuverse/miniapp`, which runs in a plain browser.
It is a copy of the game 초록의 파도 that keeps only what the demo needs: it has no ranking, no comeback and no play statistics. <!-- conventions:allow-korean -->

[Open the live demo](https://spencer0124.github.io/skkuverse-miniapp/examples/wave-run/), which the docs site serves as static files. To run it here instead, run these commands from the repository root:

```sh
pnpm install
pnpm --filter wave-run-example dev
```

## What it shows

- `public/skkuverse.json` is the manifest: `presentation` `game`, the capability `haptic`, and no backend.
  `src/main.ts` installs a fake host built from it, on an iPhone's viewport, and `src/demo.ts` boots the page through `bootGame` from `@skkuverse/miniapp/game`.
- The page draws every screen. The start, pause and result screens come from `@skkuverse/miniapp/game/ui`, inside the phone frame, and the app draws only its bar with the close button.
  Each screen pads itself with `--sv-inset-*`, so its buttons stay below the bar. The canvas has no control to keep out of the close button's way.
- Press Space or tap the right half to jump, and hold the left half or press the down arrow to duck. A crash shows the result screen with the seconds survived. Its Play again button starts a new run.
- `bootGame` hands the page what the app says. When the app hides the page, `onPause` stops the run behind the pause screen and `onSilence` silences the sound until the page is visible again.
  The Hide page and Show page buttons beside the frame send `app.visibility`. The run goes on only when the player presses Resume.
- The best time is the page's display state in `localStorage` (`src/best.ts`). It is device-local, it syncs nowhere, and it may vanish, so the demo keeps no score a server would trust.
- The panel beside the phone frame lists every message in both directions, as `host.log` records them. `examples/shared/host-panel.ts` draws it.
- `?host=none` leaves the fake host out. The page then plays on its own, as in a browser, and the Leave button is not drawn because there is no app to leave.

This example is a workspace package that depends on `@skkuverse/miniapp` as `workspace:*`, so CI builds and tests it against the SDK at the same commit. To copy it out of this repository, replace `workspace:*` with the published version.

The skyline art and the game code come from the owner's own game. `THIRD_PARTY_NOTICES.txt` holds the licence of the borrowed ZzFX tone renderer.
