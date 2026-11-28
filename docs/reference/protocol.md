---
title: Miniapp Bridge Protocol
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-28
audience: public
---

# Miniapp bridge protocol

> How a miniapp or game page and the skkuverse app talk, which methods a page may send and what unlocks each, what shell the app draws around a page, and where a page may put its content. For anyone building a miniapp or a game, or changing the app's mini-app shell or game host.

## Overview

A miniapp is a web page the app opens in a `react-native-webview`. The two sides agree on these things, all defined in `packages/miniapp/src/protocol/`. That module has no DOM, no React and no dependencies, so the app imports it from npm. skkuverse-server is CommonJS and `./protocol` has a `default` export condition, so the server can `require` it. It has not switched to it yet, and keeps a hand-copied manifest parser.

| Part | File | What it defines |
| --- | --- | --- |
| Methods | `methods.ts` | The registry, `METHODS`: every method a page may send, what unlocks it, and what it may carry |
| Messages | `messages.ts` | Notifications, requests, cancellations and responses, and the parser the app runs on every message |
| Events | `events.ts` | What the host sends a page, and the parser for a game event |
| Capabilities | `capability.ts` | The capability names a manifest declares, and the three states a host reports for each |
| Shell | `shell.ts` | What a miniapp declares in `public/skkuverse.json`, and what `shell.set` may change |
| Viewport | `viewport.ts` | Safe-area insets and the `--sv-*` CSS variables |
| Host object | `host.ts` | `window.skkuverse`, and the two scripts the app injects |

Pages use the SDK, `@skkuverse/miniapp`, and never touch the channel directly. Every call is a method of a domain, such as `Haptic.impact()` or `Link.open()`, and each domain has an `isSupported()`. The SDK holds every call to what the host serves before any message leaves the page, and throws a `MiniappError` otherwise, outside the app too, so a page checks `isSupported()` before it draws the button that makes the call. `isSupported()` means callable now: it is true only once `App.ready()` has resolved and the host grants the call. A game page is the same kind of page with the `game` presentation, speaking the `game.*` methods through `@skkuverse/miniapp/game` ([Games](#games)).

The app's generic `/webview` screen, which hosts skkuverse-web, speaks the older `@skkuverse/bridge` message set. That is a separate channel and this document does not cover it.

## Rules both sides follow

1. **A notification has no answer.** A page never waits on one and never assumes one was handled.
2. **Detect features instead of guessing versions.** A page offers a feature only when its domain's `isSupported()` is true, which it is only when `App.ready()` has resolved and the host reports the capability as `granted`. It never reads a user agent or an app version to decide.
3. **Grants follow the manifest.** A method needs a capability the page's manifest declares, or the `game` presentation, and the app grants it from the manifest the registry holds, never from the page. A few methods need neither, because the app serves them to any page it hosts. `grantState(entry, page)` says `granted`, or why not. The app answers a request it does not grant with that state as the error code, and drops a notification.
4. **Parse everything.** The app runs `parseMessage` on every message, and holds it and its params to the registry's limits in UTF-8 bytes. Anything malformed is dropped without a word. A request is the exception: it is returned whatever its method, so the app can answer `unsupported`, `not_declared` or `invalid_params`. Its `params` are what the method's guard rebuilt, or null when the method is unknown or the guard refused them, so the app never reads an object the page made. A request over its limit is dropped like a notification, because the SDK refuses one before it leaves the page.
5. **The SDK refuses first.** Before any message leaves the page, the SDK throws `not_ready` until `App.ready()` resolves, then `not_declared` or `unsupported` for a call the host does not grant, then `invalid_params` for params that are over the method's limit, cannot be serialized or fail the method's guard. What the host receives is the params the guard rebuilt. An expected outcome is a result, never an error: the SDK throws only for a call that could not have worked.
6. **The host holds events until the page says `app.ready`.** Every event the app sends before it hears `app.ready` waits, and is delivered in order when it arrives, so a page that is still rendering misses none. A response is not an event and is never held.

## Messages

Page to app goes through `window.ReactNativeWebView.postMessage(JSON)`. App to page goes through `window.skkuverse.receive(JSON)`, which the app calls with `injectJavaScript`.

| Kind | Direction | Shape |
| --- | --- | --- |
| Notification | page → app | `{ method, params }` |
| Request | page → app | `{ id, method, params }`, answered by exactly one response |
| Cancel | page → app | `{ cancel: { id } }`: the page no longer wants the answer to request `id` |
| Response | app → page | `{ id, ok: true, result }` or `{ id, ok: false, error: { code, message, data? } }` |
| Event | app → page | `{ event, data }` |

Error codes are <!-- docs-gen:begin error-codes -->`unsupported`, `not_declared`, `not_ready`, `invalid_params`, `timeout`, `cancelled`, `busy`, `rate_limited`, `backend` and `internal`<!-- docs-gen:end error-codes -->.

### Methods

`METHODS` in `methods.ts` is the one table of what a page may send. Each entry names the method (`<namespace>.<verb>`), what unlocks it, whether it is a notification or a request, a guard that rebuilds its params or refuses them, and a limit on its params in UTF-8 bytes. A request also has a timeout. A notification has none, and the type refuses one. The guard drops a field it does not know, and the parser measures the limit on `JSON.stringify(params)`.

A method needs one of these:

<!-- docs-gen:begin capability-table -->

| Grant | Unlocks |
| --- | --- |
| `haptic` | `haptic.impact` |
| `link` | `link.open` |
| `map` | `map.openPlace` |
| `miniapp` | `miniapp.open` |
| `share` | `share.open` |
| `analytics` | `analytics.track` |
| `shell` | `shell.set` |
| `backend` | `backend.call` |
| `ads.rewarded` | `ads.showRewarded` |
| `every-page`, no capability | `app.ready`, `app.close` and `app.interceptBack` |
| the `game` presentation | `game.ready`, `game.start`, `game.phase`, `game.layout` and `game.over` |

<!-- docs-gen:end capability-table -->

The game lifecycle is not a capability. The `game` presentation implies it. The `every-page` methods are not either: the app serves them to any page it hosts, whatever its manifest declares.

A page cannot detect an `every-page` method, because the host's capability map has no key for it. So the set is closed at protocol 3: a host that speaks protocol 3 serves every `every-page` method, and a test pins the three. A later method that every page may use takes a capability key of its own, which a page reads from the host map.

Every method a capability unlocks:

<!-- docs-gen:begin method-table grant=capability -->

| Method | Capability | Kind | Params | Max params | SDK | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `haptic.impact` | `haptic` | notify | `{ style: 'light' \| 'medium' \| 'heavy' \| 'soft' \| 'rigid' \| 'error' \| 'success' }` | 2 KiB | `Haptic.impact()`, `GameClient.haptic()` | Tap the device's haptic engine |
| `link.open` | `link` | notify | `{ url, appUrl? }` | 2 KiB | `Link.open()` | Open a URL outside the page |
| `map.openPlace` | `map` | notify | `{ place }` | 2 KiB | `CampusMap.openPlace()` | Close the page and open the campus map on `place` (`[<kind>:]<placeId>`) |
| `miniapp.open` | `miniapp` | notify | `{ target }` | 2 KiB | `Miniapp.open()` | Open another registered miniapp: `<id>[/path]` |
| `share.open` | `share` | notify | `{ url, text? }` | 2 KiB | `Share.open()` | Open the app's share sheet on `url`, with `text` as the message above it |
| `analytics.track` | `analytics` | notify | `{ event, params? }` | 2 KiB | `Analytics.track()` | Record an analytics event through the app, beside the app's own events |
| `app.ready` | `every-page` | notify | none | 2 KiB | `App.ready()` | The page has rendered, and the host may deliver what it held back |
| `app.close` | `every-page` | notify | none | 2 KiB | `App.close()` | Close the page |
| `app.interceptBack` | `every-page` | notify | `{ enabled }` | 2 KiB | `App.ready()`, `App.subscribe()` | Say whether the page handles Android's back button itself |
| `shell.set` | `shell` | notify | `{ header?: 'opaque' \| 'overlay', statusBar?: 'light' \| 'dark', background? }` | 2 KiB | `Shell.set()` | Change the shell mid-session |
| `backend.call` | `backend` | request, 75 s | `{ fn, data? }` | 16 KiB | - | Call one of the callables the manifest's `backend.functions` lists |
| `ads.showRewarded` | `ads.rewarded` | request, 120 s | `{ placement }` | 2 KiB | - | Show a rewarded ad for `placement` |

<!-- docs-gen:end method-table -->

<!-- docs-gen:begin request-methods -->Two request methods exist<!-- docs-gen:end request-methods -->, `backend.call` and `ads.showRewarded`. Their SDK domains have not landed, so the SDK sends neither yet. `backend.call` takes the larger limit because a callable's data can be a run's result with a trace of its input. The app's JS thread parses every message it accepts in full, so the limit is a ceiling chosen for that cost and not a figure the app measured. `backend.call` waits 75 s because Firebase's callable client gives up after 70 s, which lets the host's own `backend` error reach the page first.

`link.open` tries `appUrl` first and falls back to `url` only when nothing on the device handles the scheme. An app that takes the scheme but ignores its path never reaches `url`: Instagram opens its home feed for `instagram://p/<shortcode>`. Leave `appUrl` off for a site whose https links its app already claims, Instagram included. The app hands the https address to the OS, which opens it in that app or in the browser. `Link.handleClick()` is the handler for an `<a href target="_blank">`: inside the app it cancels the click and opens the link through the app, and outside it leaves the anchor to the browser, which keeps middle-click, long-press and popup blockers working.

`Share.open()` has no browser fallback, and neither does any other domain: outside the app, or where the app does not serve `share`, it throws. A page that wants the browser's share sheet checks `Share.isSupported()` and calls `navigator.share` itself, from a tap, since browsers allow it only inside a user gesture.

`haptic.impact` takes <!-- docs-gen:begin haptic-count -->seven<!-- docs-gen:end haptic-count --> styles: `light`, `medium`, `heavy`, `soft` and `rigid` are impact taps, `error` is a short hard tap for a slip, and `success` is the notification pattern, for a moment that comes at most once a run. A game uses the same method, so a game that taps declares `haptic`.

`backend.call` names a callable in the manifest's `backend.functions`, and the host calls `callableName(id, fn)` for the page, which is `mini_<id with "-" as "_">_<fn>`. An id is `a-z`, `0-9` and `-`, and a function name has no `_`, so the last `_` splits the two and no two pairs share a name. The manifest check refuses a pair whose name passes 63 characters, the most a Cloud Functions name has.

| Event | Data | SDK | Notes |
| --- | --- | --- | --- |
| `app.back` | none | `App.subscribe()` | The player pressed Android's back button, and the page decides what it means. Sent only while the page intercepts it |
| `app.visibility` | `{ visible: boolean }` | `App.subscribe()` | The page was hidden or shown, so a page that runs a clock pauses itself while it is hidden |
| `viewport.changed` | `Viewport` | `Viewport.subscribe()`, `useViewport()` | The safe-area insets changed |

`App.subscribe(event, handler)` and `Viewport.subscribe(handler)` return the function that stops listening. They need no `App.ready()` to listen, and the first `app.back` subscriber sends `app.interceptBack` once `App.ready()` has resolved. The SDK checks an event's data before it reaches a handler and drops a malformed one, and a handler that throws does not stop the others: its error is rethrown on a microtask of its own.

### Starting, closing and the back button

`App.ready()` is the page's handshake, and the one thing every page does. Call it once the page has rendered its first screen, because it tells the host the page is there. `MiniappRoot` calls it in an effect after it mounts, and logs a failure with `console.warn`, so a page under it need not. A page without the root calls it itself:

```ts
import { useEffect } from 'react';
import { App } from '@skkuverse/miniapp';

export function useHandshake() {
  useEffect(() => {
    App.ready().catch(() => {
      // A plain browser has no app to tell, and `ready()` says so by rejecting.
    });
  }, []);
}
```

- It waits for the injected host object, however late the app injects it. Android can run the bootstrap on a document it then replaces and inject it again once loading ends, which a slow network makes late.
- It resolves with what the host says about the page, after sending `app.ready`.
- It rejects with `unsupported` when no host appears within `HOST_WAIT_MS`, <!-- docs-gen:begin host-wait -->10 s<!-- docs-gen:end host-wait -->, which is long enough for that late injection and bounds the wait of a page in a plain browser. A page that cannot wait that long passes a shorter `waitMs`. A later call looks again.
- Until it resolves, every other call throws `not_ready`, and every domain that sends a message reports `isSupported()` false. A button drawn on `isSupported()` or `useSupported()` therefore turns on when the handshake resolves, with no reload. `App.isSupported()` and `Viewport.isSupported()` are true as soon as the host object is there: the first is how a page learns it is in the app, and the second guards a read that needs no handshake.
- Its `options` apply to the first search only. A call while the search is pending, or after it resolved, returns the same promise.
- One page makes one handshake. Callers share the promise, and `app.ready` goes out once.

Until the host hears `app.ready` it holds events, so a page that subscribes before it renders loses none.

`App.close()` sends `app.close`, and the host closes the page.

The host decides what the back button does unless the page says it handles it. The first `App.subscribe('app.back', handler)` sends `app.interceptBack { enabled: true }` and the last one to stop sends `{ enabled: false }`. Nothing is sent before `App.ready()` has resolved, so a page that subscribes but never calls it leaves the host its default. A subscriber that came first is announced once, when `ready()` resolves, just before `app.ready`. While interception is on, the host sends `app.back` and skips its default. While it is off the host does its default, which depends on the presentation:

| Presentation | Back button while no page subscribes to `app.back` |
| --- | --- |
| `shell` | Goes back in the page's history, and closes the page when there is none |
| `game` | Asks the player to confirm leaving the game |

None of `app.ready`, `app.close` and `app.interceptBack` needs a capability: the `every-page` grant covers them.

### Adding a method

Adding a method means one entry in `METHODS`, one call on an SDK domain and one handler in the app. See [add-a-bridge-method](../how-to/add-a-bridge-method.md). Anything that grants value, such as a reward or a ranking, must be confirmed by a server, never by an app response the page relays.

## The host object

Before the page's own script runs, the app injects `hostBootstrapScript({ capabilities, viewport, origin? })`. It defines:

```text
window.skkuverse = Object.freeze({
  protocol: 3,             // envelope version, not a feature list
  presentation: 'shell',   // or 'game': how the app hosts this page
  capabilities: { haptic: 'granted', share: 'not_declared', ... },  // a key an older app lacks reads as unsupported
  getViewport(),           // current viewport, a fresh copy
  receive(json),           // app → page delivery
});
```

A capability is `granted` when the page's manifest declares it and this app serves it, `not_declared` when the manifest does not declare it, and `unsupported` when the manifest declares it and this app cannot serve it. It is `not_declared` when both apply, because the page asked for nothing and is not told what the app lacks. `resolveCapabilities(declared, supported)` builds the map, so the app and the fake host apply the rule once. A boolean could not tell the last two apart, and a page that reads `unsupported` knows an older app is the reason. A host older than the SDK has never heard of a newer capability and leaves its key out of the map. The SDK reads a missing key, and a value that is none of the three states, as `unsupported`, and the host is still a host, so the page keeps every capability the app does serve. The SDK takes a host object for no host when its `protocol` is not a number, its `presentation` is neither `shell` nor `game`, or its `capabilities` is not a map, as in an object from the previous protocol version.

`receive` belongs to the app, not the SDK. On `viewport.changed` it updates its state and the CSS variables. Then it dispatches `skkuverse:message` on `window` with the message as `detail`, and the SDK listens for that event. Because the object is frozen, a page script cannot replace it.

With `origin`, the script installs nothing unless it runs in the top window of a document on exactly that origin. **A game host must pass it.** The app injects the bootstrap again from `onLoadEnd` into whatever document is loaded by then, and on Android a subframe can receive it too, so without the gate a document the web view reached some other way would get a host object that grants it methods. Without `origin` the script installs in any document, which is how the mini-app shell calls it, and the per-message origin check stays the gate.

The app delivers each message with `hostDeliverScript(origin, message)`. That script first checks `location.origin` against the page the request came from, so a response never reaches a page that has since navigated elsewhere.

## Shell

A miniapp declares the shell the app draws around it in `public/skkuverse.json`, which is served at `https://<id>.mini.skkuverse.com/skkuverse.json`:

```json
{ "shell": { "bar": "top", "header": "opaque", "statusBar": "dark", "background": "#FFFFFF" } }
```

| Field | Values | Default | Meaning |
| --- | --- | --- | --- |
| `bar` | `top`, `bottom`, `none` | `bottom` | Where the name pill goes: in the header, in a floating bottom bar with back and forward, or nowhere |
| `header` | `opaque`, `overlay` | `opaque` | Whether the page starts below a solid header, or at the top of the screen under a transparent one |
| `statusBar` | `dark`, `light` | `dark` | Status bar icon colour |
| `background` | `#RRGGBB` | `#FFFFFF` | Painted behind the page while it loads and on overscroll |

skkuverse-server fetches the manifest of every first-party miniapp and merges it into `GET /miniapps/:id`. The app therefore knows the shell before it creates the WebView, and the first frame is already right. The merge order is default, then the registry entry, then the manifest. The registry still owns identity: the start URL, the name and the verified badge. A manifest can only change presentation. A manifest change reaches users after the server's caches expire, and skkuverse-server's `docs/reference/miniapps-api.md` states for how long.

`shell.set` changes `header`, `statusBar` and `background` during a session, for example to go full-bleed for a game or switch to light icons over a dark scene. `bar` changes the layout, so only the manifest sets it.

Parsing is tolerant on both sides. An unknown key or a bad value falls back to the default, so a broken manifest never stops a miniapp from opening.

## Viewport and safe areas

The app tells the page where content may go, in CSS pixels relative to the WebView, in two layers:

- **`safeArea`**: the parts of the WebView the device itself covers, such as the status bar, a notch or the home indicator. An edge the WebView does not reach reads zero.
- **`contentSafeArea`**: the parts the app's own UI covers, such as an overlay header or the bottom bar.
- **`chrome`**: `glass` when that UI is translucent Liquid Glass (iOS 26 and later), `opaque` otherwise.

```text
 ┌──────────────────────────┐ ─┐
 │ status bar               │  │ safeArea.top          ┐
 ├──────────────────────────┤ ─┤                       │ --sv-inset-top
 │ ‹  header (overlay)   ⋯  │  │ contentSafeArea.top   ┘
 ├──────────────────────────┤ ─┘
 │                          │
 │   page content           │
 │                          │
 ├──────────────────────────┤ ─┐
 │ ‹  [ name pill ]  ›      │  │ contentSafeArea.bottom ┐
 ├──────────────────────────┤ ─┤                        │ --sv-inset-bottom
 │ home indicator           │  │ safeArea.bottom        ┘
 └──────────────────────────┘ ─┘
```

The app injects the values itself, as CSS variables on `<html>` and through `getViewport()`, and does not rely on `env(safe-area-inset-*)`. That CSS function reads zero on recent Android WebViews, and on iOS it doubles up when the scroll view also insets.

| Variable | Value |
| --- | --- |
| `--sv-safe-{top,bottom,left,right}` | `safeArea` |
| `--sv-content-{top,bottom,left,right}` | `contentSafeArea` |
| `--sv-inset-{top,bottom,left,right}` | their sum |
| `html[data-sv-chrome]` | `glass` or `opaque` |

Outside the app, `MiniappRoot` sets them to the browser's `env(safe-area-inset-*)` and the content layer to zero, so they are always defined and an allowed page still clears the notch in Safari.

Paint the background edge to edge and keep content inside `--sv-inset-*`. The CSS, the choice between an opaque and an overlay header, and checking the result in a desktop browser are in [lay-out-for-safe-areas](../how-to/lay-out-for-safe-areas.md).

## Games

A game is a page whose manifest says `presentation: "game"`, which the app hosts in its game screen rather than the mini-app shell. It shares this envelope, the host object and the viewport. The `game` presentation unlocks the `game.*` methods, and a page that is not a game is refused them as `not_declared`. Every other method a game uses, such as `haptic.impact`, needs the capability its manifest declares, as in any page. The app hosts games over this channel only, never the previous one (`window.__host` with `game:*` and `host:*` messages), and drops a message from it.

The page owns gameplay. The host owns everything a run is worth: the best score, sign-in and the leaderboard. So the page reports what happened and the host tells it what to do next. A ranked result is verified outside the page, never trusted from `game.over`.

### Game methods

All are notifications from the page.

<!-- docs-gen:begin method-table grant=game -->

| Method | Kind | Params | Max params | Sent by | Notes |
| --- | --- | --- | --- | --- | --- |
| `game.ready` | notify | `{ rect? }` | 2 KiB | `bootGame()` | The page can be shown |
| `game.start` | notify | none | 2 KiB | `GameClient.start()` | A run began |
| `game.phase` | notify | `{ phase: 'ready' \| 'running' \| 'paused' \| 'crashed' }` | 2 KiB | `GameClient.phase()` | The run moved to another phase |
| `game.layout` | notify | `{ rect }` | 2 KiB | `GameClient.layout()` | A rectangle the host draws over moved, after a resize for example |
| `game.over` | notify | `{ score, ticks, hit, revives, revivesLeft, validator?, stats?, telemetry? }` | 2 KiB | `GameClient.over()` | The run ended |

<!-- docs-gen:end method-table -->

A rectangle is `{ x, y, width, height }` in CSS pixels, relative to the web view. `game.over` is rebuilt from its declared fields only, since its score is what gets submitted: `score`, `ticks`, `revives` and `revivesLeft` are safe non-negative integers, and `hit` is the game's own word for what ended the run, or `null`. `validator` is the version a ranked page was built for, `<gameId>@<n>`. `stats` are figures the result shows and `telemetry` describes how the run was played; neither is submitted. A malformed `rect` on `game.ready`, or a malformed `validator`, `stats` or `telemetry`, is dropped alone and the message kept. The limits are in `params.ts`, and a test pins the largest `game.over` inside the method's limit.

### Game events

<!-- docs-gen:begin event-table -->

| Event | Data | Handler | Notes |
| --- | --- | --- | --- |
| `game.init` | `{ hi, sound }` | `onInit` | - |
| `game.pause` | none | `onPause` | Stop the run's clock and its audio |
| `game.resume` | none | `onResume` | - |
| `game.sound` | `{ on }` | `onSound` | The player's sound setting changed |
| `game.reset` | none | `onReset` | Back to the title, with no run started: the player closed the result |
| `game.restart` | none | `onRestart` | Start a new run straight away |

<!-- docs-gen:end event-table -->

A page obeys every event. Pause stops the run's clock and its audio, sound off silences all of the page's audio, and reset returns to the title. A page never pauses or mutes itself on a visibility or focus change; it may count them as telemetry.

### Versions

`window.skkuverse.protocol` is the envelope's version, `PROTOCOL_VERSION` in `packages/miniapp/src/protocol/messages.ts`, and it is the only version. There are no game versions and no table of host releases. A page asks whether the host serves a capability, which a domain's `isSupported()` answers from the host object, and a host that lacks one reports `unsupported` where an older version number could only be guessed at.

### Booting a game

```ts
import { bootGame } from '@skkuverse/miniapp/game';
import type { GameOver, Viewport } from '@skkuverse/miniapp/protocol';

declare const loop: {
  ready(hi: number, sound: boolean): void;
  pause(): void;
  resume(): void;
  reset(): void;
  restart(): void;
  fit(viewport: Viewport): void;
  onRunStart?: () => void;
  onCrash?: (result: Omit<GameOver, 'validator'>) => void;
};
declare function setSoundOn(on: boolean): void;
declare function unlockSound(): void;

const game = bootGame({
  onInit: ({ hi, sound }) => loop.ready(hi, sound),
  onPause: () => loop.pause(),
  onResume: () => loop.resume(),
  onSound: (on) => setSoundOn(on),
  onReset: () => loop.reset(),
  onRestart: () => loop.restart(),
  onAudioUnlock: unlockSound,
  onViewport: (viewport) => loop.fit(viewport),
});

loop.onRunStart = () => game.start();
loop.onCrash = (result) => game.over({ ...result, validator: 'wave-run@1' });
```

`bootGame` is the first thing a game's entry calls. In order, it:

1. Installs the page guard: an input event a script dispatched never reaches the game, the clipboard, drags, the long-press menu and an iOS pinch are blocked, and the clock, the dice, the timers and `requestAnimationFrame` are pinned. `window.skkuverse` needs no pin, because the bootstrap defines it non-writable.
2. Subscribes to the host's events.
3. Looks for the host until `window.skkuverse` and `window.ReactNativeWebView` both exist: every `HOST_POLL_MS` for `HOST_WAIT_MS`, then every `HOST_SLOW_POLL_MS` and on each `load` and `pageshow` for as long as the page is open (`packages/miniapp/src/game/boot.ts`). Android can run the before-load bootstrap on a document it then replaces, and the host injects it again when loading ends, which on a slow network can come after `HOST_WAIT_MS`. When `HOST_WAIT_MS` passes with no host, `bootGame` calls `onNoHost` and the page shows nothing interactive, but it keeps looking. A host that does not present the page as a game ends the search with `onNoHost`. Either way `onNoHost` is called at most once.
4. Shakes hands with `App.ready()`, which sends `app.ready`, and then sends `game.ready`, with the rectangle from `rect()` when the page gives one. A host found after `onNoHost` gets both, and `onInit` follows as usual, so a page must be able to leave its no-host state.

Until `game.init` arrives, `start()` refuses and every other event is ignored, so no run starts before the host has spoken. `onAudioUnlock` runs on every press the player made, before the game hears it: iOS opens audio only inside a tap, and later presses wake a context the OS suspended.

A game reads its safe area the way a miniapp does. The host's bootstrap sets `--sv-inset-*` on `<html>` before the page's script runs, and updates them on `viewport.changed`, so CSS needs nothing from `bootGame`:

```css
#stage { position: fixed; inset: 0; padding: var(--sv-inset-top) var(--sv-inset-right) var(--sv-inset-bottom) var(--sv-inset-left); }
```

A canvas sized in script takes the same numbers from `onViewport`, once the host is found and then on every change.

### Testing a game

`@skkuverse/miniapp/testing` is for tests, never for a page:

- `createFakeHost()` stands in for the game host. It runs the real `hostBootstrapScript`, records what the page posts, holds every event until the page sends `app.ready`, answers `game.ready` with `game.init`, and sends events (`pause()`, `restart()`, `back()`, `visibility()` and the rest). A notification the page may not send is logged and acted on by nothing, as the app drops it. It needs a `window`, from a browser, jsdom or a test's own stub. It runs the bootstrap with `new Function`, so it cannot run under the production game headers.
- `checkGameContract(host.log)` and `assertGameContract(host.log)` hold a page to the contract and name each rule it broke, listed below.
- `BOUND_FIXTURES` are the pinned bound points of the ranked games, which the games' bound tests and tests outside this repository both assert. They are also published as plain JSON, `@skkuverse/miniapp/fixtures/bounds.json`, for a CommonJS consumer: `require` it, or `import` it `with { type: 'json' }` from an ES module.

The contract's rules, by the name `checkGameContract` reports:

<!-- docs-gen:begin contract-rules -->

- `every-message-parses`: each message parses as an `app.*` or `game.*` notification or `haptic.impact`.
- `first-message-ready`: the first message that is not an `app.*` one is `game.ready`.
- `no-start-before-init`: no `game.start` before the host sent `game.init`.
- `start-before-over`: every `game.over` belongs to a run that `game.start` began.
- `one-over-per-run`: at most one `game.over` per run.

<!-- docs-gen:end contract-rules -->

### Hosts and failures to test against

`createFakeHost` takes a `preset`, a named host state, and `failureModes`, a table of what the host does to the request methods it names. `presentation` says how the host presents the page, `capabilities` is what the page's manifest declares, and `unsupported` names declared capabilities the host cannot serve. A page is tested against the hosts and failures it will meet without the real app:

```ts
import { createFakeHost } from '@skkuverse/miniapp/testing';

const host = createFakeHost({ preset: 'granted', failureModes: { 'backend.call': 'busy' } });
host.install();

host.use({ 'backend.call': 'rate_limited' }, { once: true });
host.resetHandlers();
host.dispose();
```

The presets and the failure modes are two tables. A field passed beside `preset` wins over the preset's, so `createFakeHost({ preset: 'granted', capabilities: [] })` keeps the iPhone viewport and declares nothing. A preset presents the page as a game unless it says otherwise, so a page the app's shell hosts passes `presentation: 'shell'` beside it.

<!-- docs-gen:begin host-presets -->

| Preset | Presents as | Declares | Viewport | What it is |
| --- | --- | --- | --- | --- |
| `granted` | game | every capability | inset top 91 px, bottom 34 px | Presents the page as a game and declares every capability, on the iPhone viewport. |
| `nothing-granted` | shell | none | inset top 91 px, bottom 34 px | The host is there and the page declares no capability, so every SDK call takes its fallback. |
| `no-host` | - | none | - | No host ever appears: `install()` does nothing, as in a plain browser. |
| `late-host` | game | every capability | inset top 91 px, bottom 34 px | The host appears 15000 ms after `install()`, later than a game page waits before it calls `onNoHost`. |
| `slow-init` | game | every capability | inset top 91 px, bottom 34 px | The host answers `game.ready` with `game.init` 2000 ms late. |

<!-- docs-gen:end host-presets -->

A failure mode changes only the method it names, and only a request method can be named. A named method joins the host's grants: its capability is declared and supported, because the SDK rejects a request for a method the host does not grant before it posts anything, and without that every failure mode would measure the grant check. A request with no mode resolves `null`.

The host also enforces the grants it reports. A request for a method whose capability is not `granted` gets an error response whose code is the state, `not_declared` or `unsupported`. A request that names a method the registry does not list, or a notify method, gets `unsupported`, and a request whose params fail the guard gets `invalid_params`. A `cancel` is logged and changes nothing.

<!-- docs-gen:begin failure-modes -->

| Failure mode | What the page sees |
| --- | --- |
| `ErrorCode` | The request rejects at once with a `MiniappError` whose `code` is the mode. `timeout` is the exception, below. |
| `'timeout'` | The host never answers, so the request rejects with `timeout` after its own `timeoutMs`, the method's by default. |
| `{ slowMs: number }` | The host answers with a `null` result after the given milliseconds. |

<!-- docs-gen:end failure-modes -->

`use(overrides, { once })` layers modes over `failureModes`. The newest override of a method wins, a `once` override answers the next request to its method only, and `resetHandlers()` drops every override. `use()` on a host that is already installed throws for a method the host does not grant, because the bootstrap froze the capability map: name the method in `failureModes`, or call `use()` before `install()`. The host logs each answer as the event `response`.

## Outside the app

`MiniappRoot` blocks a plain browser by default. It renders a full-screen "스꾸버스 앱에서 열기" page linking to `https://skkuverse.com/p/m/<id>`. <!-- conventions:allow-korean: the gate's button label, quoted as product copy --> That universal link opens the app when it is installed and shows the store links otherwise. A miniapp opts out with `browser="allow"`. On localhost and private addresses, or with `dev`, it never blocks and shows a small banner instead.

The gate is presentation, not protection. The page's HTML and JavaScript are public by nature. Anything that must not be reachable from a browser needs a server check.

## Related

- [architecture](../explanation/architecture.md): how the SDK, the app and the server fit together
- [0001-sdk-distribution](../decisions/0001-sdk-distribution.md): why this is an npm package
- [0002-miniapp-protocol-shell-viewport](../decisions/0002-miniapp-protocol-shell-viewport.md): why this protocol, manifest and viewport
- `skkuverse-app/docs/decisions/0006-miniapp-webview-push-architecture.md`: the origin gate
- `skkuverse-server/docs/reference/miniapps-api.md`: the registry and the manifest merge
