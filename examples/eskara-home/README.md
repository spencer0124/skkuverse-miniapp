# ESKARA home example

A demo reshaped from the home page of the ESKARA 2026 festival guide, a miniapp that ran inside the skkuverse app, on `@skkuverse/miniapp` and `@skkuverse/ui`.
It keeps the festival home's notice, lineup strip and page list. Two rows, the shuttle row and the map row, were added for the demo.
It runs in a plain browser, and each tap sends an SDK call that the fake host acts out. In the app, the rows navigated within the page and sent none of these calls.

[Open the live demo](https://spencer0124.github.io/skkuverse-miniapp/examples/eskara-home/), which the docs site serves as static files. To run it here instead, run these commands from the repository root:

```sh
pnpm install
pnpm --filter eskara-home-example dev
```

## What it shows

- `public/skkuverse.json` is the manifest: `presentation` `shell`, the capabilities `haptic`, `link` and `map`, and no backend.
  `src/main.tsx` installs a fake host built from it before the page renders, then mounts the page inside a phone frame.
- A tap on a row runs `tapRow` in `src/Home.tsx`. It calls `Haptic.impact`, then the row's action, each only where `isSupported()` is true.
  A page row calls `Link.open` with a demo address shaped like the app's `/p/m/<id>` links, and the map row calls `CampusMap.openPlace` with a place id.
  Only `/p/m/<id>` is a documented format (`docs/reference/protocol.md`). The demo does not claim that these paths open those pages.
- The map row is drawn only while `useSupported(CampusMap)` is true.
- The panel beside the frame lists every message, as `host.log` records them, and acts each one out on the frame.
  `haptic.impact` shakes the frame, `link.open` opens a sheet titled with the page's name, and `map.openPlace` opens a map card.
  The Hide page and Show page buttons send `app.visibility`.
  The real app draws something different, and what you see here is only the demo's stand-in for it.
  `examples/shared/host-panel.ts` draws the panel, and `src/panel.ts` says what each sheet shows.
- The lineup strip shows each act's name and day on a plain tile. The official artist images, the festival maps and the inbox feed are left out of the demo.
- `?host=none` leaves the fake host out. A tap then sends nothing and opens nothing, and the map row is not drawn because no app grants a map. The panel says no host is installed.

This example is a workspace package that depends on `@skkuverse/miniapp` as `workspace:*`, so CI builds and tests it against the SDK at the same commit. To copy it out of this repository, replace `workspace:*` with the published version.
