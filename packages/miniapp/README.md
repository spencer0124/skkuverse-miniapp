# @skkuverse/miniapp

[![npm](https://img.shields.io/npm/v/@skkuverse/miniapp?logo=npm)](https://www.npmjs.com/package/@skkuverse/miniapp) [![Apache-2.0 License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/spencer0124/skkuverse-miniapp/blob/main/LICENSE)

The SDK a skkuverse miniapp uses to talk to the skkuverse app: typed calls over the bridge protocol, React bindings, a runtime for game pages, the manifest schema and a fake host for tests.

## Features

- **Typed calls to the app.** Every call is a method of a domain, such as `Haptic.impact()`, `Share.open()`, `Link.open()`, `CampusMap.openPlace()`, `Ads` and `Leaderboard`.
- **One gate for every call.** Each domain has an `isSupported()`. A call the app does not serve throws a `MiniappError` before any message leaves the page, outside the app too, so a page checks `isSupported()` before it draws the button that makes the call.
- **React bindings.** `MiniappRoot` frames the page, blocks plain browsers unless told otherwise, and turns on a dev banner and mock insets in development. The hooks `useSupported`, `useIsInApp`, `useCapabilities` and `useViewport` follow the app's state.
- **Safe areas as CSS variables.** The page reads the insets of the status bar, the notch and the app's own bar from `--sv-inset-top`, `--sv-inset-bottom` and their siblings.
- **A runtime for game pages.** `bootGame` installs the page guard, tells the app the page is ready, and turns pause, resume and back into callbacks. `./game/ui` draws the start, pause, result and rewarded-offer screens in plain DOM.
- **The manifest schema.** `parseManifest` validates `public/skkuverse.json` and lists every problem in one error. The same schema ships as JSON Schema for an editor.
- **Test without the app.** `./testing` holds a fake host built from one manifest and the protocol contract a game keeps, for vitest or a browser.
- **No dependencies where a page needs none.** The SDK, `./protocol`, `./game`, `./game/ui` and `./testing` import no package, and CI fails when one does.

## Install

```sh
pnpm add @skkuverse/miniapp react react-dom
```

React 19 is an optional peer dependency, needed for `./react`, and the quick start below also imports `react-dom`. A page without React installs `@skkuverse/miniapp` alone. `./react/ui` also needs `@skkuverse/ui`.

## Quick start

```tsx
import { createRoot } from 'react-dom/client';
import { MiniappRoot } from '@skkuverse/miniapp/react';

function App() {
  return <main>Hello</main>;
}

createRoot(document.getElementById('root')!).render(
  <MiniappRoot id="mukja">
    <App />
  </MiniappRoot>,
);
```

In a Vite app, pass `dev={import.meta.env.DEV}` to `MiniappRoot` for the dev banner and mock insets. Without `dev` it turns them on at localhost and private addresses.

`MiniappRoot` calls `App.ready()` after it mounts, and a page without it calls it once it has rendered. A call made before it resolves does not wait: it throws a `MiniappError` with `not_ready`. So await `App.ready()`, or check `isSupported()`, before each call:

```ts
import { App, CampusMap, Haptic, Link } from '@skkuverse/miniapp';

App.ready().then(
  () => {
    if (Haptic.isSupported()) Haptic.impact('light');
    if (Link.isSupported()) Link.open('https://open.spotify.com/track/…', { appUrl: 'spotify:track:…' });
    if (CampusMap.isSupported()) CampusMap.openPlace('event:42');
  },
  () => {
    // A plain browser has no app: every domain is unsupported.
  },
);
```

Keep content clear of the app's bars with the inset variables:

```css
.page { padding-top: calc(var(--sv-inset-top) + 16px); }
```

Declare the shell the app draws around the page in `public/skkuverse.json`.

## Entry points

| Entry | What it holds |
| --- | --- |
| `@skkuverse/miniapp` | The SDK. |
| `@skkuverse/miniapp/protocol` | The contract with the app, with no DOM, React or dependencies. |
| `@skkuverse/miniapp/manifest` | The manifest schema and `parseManifest`. It is the only entry that imports a package, `zod`, and it is for tools and tests, not for page code: zod 4 probes `new Function` when it loads, the production CSP blocks that, and `miniapp-contract` exits 2 for a page whose bundle does it. |
| `@skkuverse/miniapp/schema/skkuverse.schema.json` | The same schema as JSON Schema, for an editor. |
| `@skkuverse/miniapp/react` | `MiniappRoot`, which blocks plain browsers unless `browser="allow"`, and the hooks. |
| `@skkuverse/miniapp/react/ui` | `MapButton`, which needs `@skkuverse/ui`. |
| `@skkuverse/miniapp/game` | `bootGame`, which a game page boots through, and the page guard. |
| `@skkuverse/miniapp/game/ui` | The start, pause, result and rewarded-offer screens a game page draws in plain DOM, and `@skkuverse/miniapp/game/ui/style.css` their stylesheet. |
| `@skkuverse/miniapp/testing` | A fake host and the protocol contract, for tests. `@skkuverse/miniapp/testing/firebase` is its optional backend handler for a Firebase Functions emulator. |
| `@skkuverse/miniapp/fixtures/bounds.json` | The pinned score bounds of the ranked games. |

## Build a game page

```ts
import { bootGame } from '@skkuverse/miniapp/game';
import { createPauseScreen, createStartScreen } from '@skkuverse/miniapp/game/ui';
import '@skkuverse/miniapp/game/ui/style.css';

let clock: number | undefined;
const run = () => { clock = window.setInterval(() => {}, 1000 / 60); };
const stop = () => window.clearInterval(clock);

const pause = createPauseScreen({ title: 'Paused', resumeLabel: 'Resume', onResume: () => { pause.hide(); run(); } });
const start = createStartScreen({ title: 'Wave run', startLabel: 'Start', onStart: () => { start.hide(); run(); } });

// The page draws every screen, so the app tells it only what happened around it.
bootGame({
  onPause: () => { stop(); pause.show(); },
  onSilence: (silent) => console.log(silent ? 'sound off' : 'sound on'),
});
start.show();
```

## Documentation

- [Protocol reference](https://github.com/spencer0124/skkuverse-miniapp/blob/main/docs/reference/protocol.md): the methods a page may send and what unlocks each
- [Miniapp spec](https://github.com/spencer0124/skkuverse-miniapp/blob/main/docs/reference/miniapp-spec.md): what a miniapp or a game has to be before skkuverse hosts it
- [Test without the app](https://github.com/spencer0124/skkuverse-miniapp/blob/main/docs/how-to/test-without-the-app.md): the fake host in vitest or from the command line
- [Docs site](https://spencer0124.github.io/skkuverse-miniapp/), with live demos that run against the fake host
