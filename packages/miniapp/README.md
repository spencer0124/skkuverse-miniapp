# @skkuverse/miniapp

The SDK a skkuverse miniapp uses to talk to the skkuverse app. Every call is a method of a
domain, and each domain has an `isSupported()`, which is true once `App.ready()` has resolved
and the app serves the call. `MiniappRoot` calls `App.ready()` after it mounts, and a page
without it calls it once it has rendered. A call the app does not serve throws a
`MiniappError`, outside the app too, so a page checks `isSupported()` before it draws the
button that makes the call.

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

```css
.page { padding-top: calc(var(--sv-inset-top) + 16px); }
```

- `@skkuverse/miniapp` is the SDK.
- `@skkuverse/miniapp/protocol` is the contract with the app, with no DOM, React or dependencies.
- `@skkuverse/miniapp/manifest` holds the manifest schema and `parseManifest`, which throws one error that lists every problem. It is the only entry that imports a package, `zod`, and it is for tools and tests, not for page code: zod 4 probes `new Function` when it loads, the production CSP blocks that, and `miniapp-contract` exits 2 for a page whose bundle does it. `@skkuverse/miniapp/schema/skkuverse.schema.json` is the same schema as JSON Schema, for an editor.
- `@skkuverse/miniapp/react` holds `MiniappRoot`, which blocks plain browsers unless `browser="allow"`, and the hooks.
- `@skkuverse/miniapp/react/ui` holds `MapButton`, which needs `@skkuverse/ui`.
- `@skkuverse/miniapp/game` holds `bootGame`, which a game page boots through, and the page guard.
- `@skkuverse/miniapp/game/ui` holds the start, pause and result screens a game page draws in plain DOM, and `@skkuverse/miniapp/game/ui/style.css` their stylesheet.
- `@skkuverse/miniapp/testing` holds a fake host and the protocol contract, for tests. `@skkuverse/miniapp/testing/firebase` is its optional backend handler for a Firebase Functions emulator.
- `@skkuverse/miniapp/fixtures/bounds.json` holds the pinned score bounds of the ranked games.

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

Declare the shell the app draws around the page in `public/skkuverse.json`.

See the [protocol reference](https://github.com/spencer0124/skkuverse-miniapp/blob/main/docs/reference/protocol.md).
