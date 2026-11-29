# Stage timetable example

A small shell miniapp on `@skkuverse/miniapp` and `@skkuverse/ui`, which runs in a plain browser.
It is shaped like a festival stage timetable, and its acts are made up.

[Open the live demo](https://spencer0124.github.io/skkuverse-miniapp/examples/stage-timetable/), which the docs site serves as static files. To run it here instead, run these commands from the repository root:

```sh
pnpm install
pnpm --filter stage-timetable-example dev
```

## What it shows

- `public/skkuverse.json` is the manifest: `presentation` `shell`, the capabilities `haptic` and `share`, and no backend.
  `src/main.tsx` hands it to `createFakeHost` through `installDemoHost` (`examples/shared/demo-host.ts`), so the fake host grants the page what it declares and nothing else.
- `<MiniappRoot>` calls `App.ready()` once the page has rendered. The page then asks `useSupported(Haptic)` and `useSupported(Share)` before it draws a control that calls them.
- Each tap on Star calls `Haptic.impact` and each tap on Share calls `Share.open`. The panel at the bottom lists every message the fake host received, in order, starting with `app.ready`.
  The tests read the same record from `host.methods()`.
- `?host=none` leaves the fake host out. The page then runs as it would in a plain browser: it sends nothing and draws no Share button, because no app grants `share`.
- The page keeps clear of the app's bar with `padding-top: var(--sv-inset-top)`, which the fake host sets.

This example is a workspace package that depends on `@skkuverse/miniapp` as `workspace:*`, so CI builds and tests it against the SDK at the same commit. To copy it out of this repository, replace `workspace:*` with the published version.
