# @skkuverse/miniapp

## 0.5.0

### Minor Changes

- db76348: Every miniapp, game or not, is one kind of package described by one manifest, and the app draws only its bar. This release is breaking. A `0.4.x` range never resolves to it, and every page migrates once.

  **Domains replace the flat functions.** The SDK exports `App`, `Haptic`, `Link`, `CampusMap`, `Miniapp`, `Share`, `Analytics`, `Shell`, `Viewport`, `Backend`, `Ads` and `Leaderboard`. Each call is one wire method: `Haptic.impact()`, `Link.open()`, `Share.open()`, `CampusMap.openPlace()`, `Backend.call()`, `Ads.showRewarded()`, `Leaderboard.open()`. The flat `haptic`, `openUrl`, `handleLinkClick`, `openMapPlace`, `canOpenMap`, `openMiniapp`, `canOpenMiniapp`, `share`, `canShare`, `track`, `ready`, `setShell`, `getViewport`, `onViewportChange`, `getCapabilities`, `hasCapability`, `isInApp`, `notify`, `request` and `onEvent` are gone. `App.subscribe(event, handler)` and `Viewport.subscribe(handler)` return the unsubscribe function. The map domain is `CampusMap`, so importing it does not shadow the built-in `Map`.

  **A page awaits `App.ready()` once.** It resolves with `HostInfo` when the injected host object exists, however late, and sends `app.ready`. It rejects with `unsupported` after 10 s with no host, and the SDK keeps looking, so a host that appears later is connected. `MiniappRoot` and `bootGame` call it for the page. The host holds every event until it hears `app.ready`.

  **Every call goes through one gate.** Before a message leaves the page, a call throws a `MiniappError`: `not_ready` until `App.ready()` resolves, `not_declared` or `unsupported` for a capability the host does not grant, and `invalid_params` for params that are over the method's byte limit or that its guard refuses. This holds outside the app too, and no domain has a browser fallback. A domain's `isSupported()` means callable now: it is false until `App.ready()` resolves, then true only when the host reports the capability `granted`. `App.isSupported()` and `Viewport.isSupported()` need no handshake. An expected outcome is a result, never an error. `useSupported(domain)` replaces `useCanOpenMap` and `useCanOpenMiniapp`, and draws again when the page becomes ready. `MiniappRoot`, `useIsInApp` and `useCapabilities` follow the same signal, so a host that Android injects late lifts the browser gate with no reload.

  **`./manifest` is a new entry.** `parseManifest` reads the manifest strictly: an unknown key fails, and one `ManifestError` lists every problem with its path. A manifest has an `id`, a `presentation` (`shell` or `game`), the `capabilities` the host may grant, and a `backend` of `none`, `firebase { functions }`, `pages` or `http { origins }`. A `shell` page also has a `shell` block, and a `game` manifest has none. `presentation` picks only the bar the app draws: the shell's full bar, or a game's transparent bar with the close button. A manifest holds no name or logo, because the registry holds them. `@skkuverse/miniapp/schema/skkuverse.schema.json` is the same schema as JSON Schema 2020-12, for an editor. `./manifest` is the only entry that imports `zod`.

  **`./protocol` has one registry, `METHODS`.** Each entry names a method, the capability that unlocks it (or `every-page`), its kind, its params guard, its limit in UTF-8 bytes and, for a request, its timeout. `parseMessage`, the SDK's types, the fake host and the protocol reference read it. `app.ready`, `app.close` and `app.interceptBack` need no capability. `window.skkuverse` is `{ protocol, presentation, capabilities }`, where each capability is `granted`, `not_declared` or `unsupported`. The envelope gains `cancel { id }` and `ack { id }`, and the error codes are `unsupported`, `not_declared`, `not_ready`, `invalid_params`, `timeout`, `cancelled`, `busy`, `rate_limited`, `backend` and `internal`. The host acks a request it accepts, the SDK waits `ACK_TIMEOUT_MS` (2 s) for it and rejects with `internal` when it does not come, and the method's timeout counts from the ack. Each way the page gives up posts `cancel`. `./protocol` also exports `callableName`, `PLACEMENT_PATTERN` and `parseRewardOutcome`, and loads with `require`, where Node 22.12 or later loads an ES module that has no top-level `await`.

  **`Backend`, `Ads` and `Leaderboard`.**

  - `Backend.call(fn, data, { signal, timeoutMs })` calls a function that `backend.functions` lists, through the app, which holds the credential, so the page imports no Firebase SDK. It resolves with what the function returned, a refusal the function decides included. It rejects with `not_declared` for an unlisted name and with `backend` and `data.code` when the transport or the function failed.
  - `Ads.showRewarded({ placement, signal })` resolves `{ granted: true, rewardId }` or `{ granted: false, reason }`, with `reason` one of `dismissed`, `no_fill`, `rate_limited` or `unavailable`. The page draws the offer, and the app runs the ad and decides the grant. The page shows a reward only for `granted: true` and passes the `rewardId` to its own backend, which checks it against the app's record. The call has no timeout after the ack, so a watched ad is never voided by a clock. `Ads.isAvailable()` and `Ads.subscribeAvailability()` follow `ads.availability`.
  - `Leaderboard.open()` opens the app's ranking, with the `leaderboard` capability. The page is hidden meanwhile, so it hears `app.visibility`.

  **A game draws its own screens.** The host-overlay protocol is deleted: the `game.*` methods and events, `GameClient`, `GameOver` and its reward ids, `GamePhase`, `GameRect`, `GAME_PROTOCOL` and the `game` grant. `bootGame(handlers, options?)` from `./game` installs the page guard, sends `app.ready` one microtask later and turns the app's events into `onPause`, `onResume`, `onSilence(silent)`, `onBack` and `onReady`. It returns the function that stops it. The new entry `./game/ui` holds `createStartScreen`, `createPauseScreen`, `createResultScreen` and `createRewardedOfferScreen`, plain DOM that pads by the safe area, and its stylesheet is `./game/ui/style.css`. A game keeps its best score and sound switch itself, as display state only.

  **`./testing` is one fake host.** `createFakeHost({ manifest, handlers, failures, unsupported, viewport, hostDelayMs, adsAvailable })` derives the capability map from the manifest, answers each request through a typed handler, and plays failures per method (an error code, `'dropped'`, `{ slowMs }`, `{ lateMs }`). It speaks the app's JSON wire, defines `window.skkuverse` by a call and runs no `new Function`, so a game's CSP needs no `unsafe-eval` to host it. It acks every request it accepts, drops a request the page cancelled, records each ad grant in `grants`, and has `back()`, `visibility()` and `closeLeaderboard()`. `checkGameContract` keeps one rule, `every-message-parses`. The `./testing/firebase` entry exports `firebaseEmulatorBackend({ projectId, region })`, a `backend.call` handler for the Functions emulator that uses `fetch` and no package.

  **Removed exports.** The list below is the difference between the export lists of `0.4.2` and this release, taken entry by entry.

  - `.` loses the flat functions named above and the types `HapticOptions`, `OpenUrlOptions` and `ShareResult`.
  - `./protocol` loses `PROTOCOL_VERSION`, `MANIFEST_PATH`, `Manifest`, `parseManifest`, `NOTIFY_METHODS`, `NotifyMethods`, `RequestMethods`, `MiniappNotifyMethod`, `MiniappNotifyMethods`, and every game name: `GAME_EVENTS`, `GAME_NOTIFY_METHODS`, `GAME_PROTOCOL`, `GameEventMessage`, `GameHapticStyle`, `GameHostEvent`, `GameHostEvents`, `GameInit`, `GameNotifyMethod`, `GameNotifyMethods`, `GameOver`, `GamePhase`, `GameRect`, `GameStats` and `parseGameEvent`. `METHODS` replaces the method lists, and `./manifest` holds `Manifest` and `parseManifest`.
  - `./game` loses `GameClient`, `GAME_PROTOCOL`, `GameHapticStyle`, `GameInit`, `GameOver`, `GamePhase`, `GameRect`, `GameStats`, `Viewport`, `HOST_WAIT_MS`, `HOST_POLL_MS`, `HOST_SLOW_POLL_MS`, `lockGlobals`, `installGuard` and `blocksEvent`. `bootGame` and `installPageGuard` remain, and `Viewport` is exported from `.`.
  - `./react` loses `useCanOpenMap` and `useCanOpenMiniapp`. `useSupported` replaces both.
  - `./react/ui` and the rest of `./testing` keep every name they had.
  - The package no longer ships `dist/miniapp-sdk.global.js`.

  **Changed protocol exports.** `hostBootstrapScript` takes `{ presentation, capabilities, viewport, origin? }`, where `capabilities` is the `CapabilityMap` that `resolveCapabilities(declared, supported)` returns, no longer a list of method names. `window.skkuverse` gains `presentation` and carries that map. The new `./protocol` exports `Grant`, `PageGrants`, `grantState`, `capabilityState`, `findMethod`, `CAPABILITIES` and `Presentation` are how the app decides whether a page may call a method.

  **New `App.canClose()`.** It is true once `App.ready()` has resolved, because `App.close()` throws `not_ready` before. A page draws its leave button on it. `App.isSupported()` is true as soon as the host object exists.

  **Fake host migration.** These are the changes to what a test written for `0.4.2` calls.

  - The `capabilities` option, a list of method names, is gone. Pass `manifest: { capabilities: [...] }`, or a manifest from `parseManifest`. A capability the host cannot serve goes in `unsupported`.
  - The `init` option and the `init()` method are gone, because `game.init` is gone. `createFakeHost` answers `app.ready` and delivers the events it held.
  - `pause()`, `resume()`, `sound()`, `reset()`, `restart()` and `revive()` are gone with the `game.*` events. Use `visibility(visible)` for a pause and a resume, `back()` for Android's back button, and `send(event, data)` for any other event.
  - Script a request with `handlers`, keyed by method name, and a failure with `failures` or `fail(failures, { once })`. `resetFailures()` drops the overrides that `fail()` made.
  - `checkGameContract` and `assertGameContract` keep one rule, `every-message-parses`. The rules `first-message-ready`, `no-start-before-init`, `start-before-over` and `one-over-per-run` are gone.

### Patch Changes

- Updated dependencies [3056b98]
  - @skkuverse/ui@0.1.3

## 0.4.2

### Patch Changes

- 0a41995: `hostBootstrapScript` and `hostDeliverScript` escape `<`, `>` and `/` in the values they embed, so neither script can be closed early when it sits in an HTML `<script>` element. What the scripts do is unchanged.
- f4eb98c: Point the repository metadata at skkuverse/skkuverse-miniapp.
- Updated dependencies [f4eb98c]
  - @skkuverse/tokens@0.1.1
  - @skkuverse/ui@0.1.2

## 0.4.1

### Patch Changes

- 7c9a598: `bootGame` no longer leaves the page dead when the host is later than `HOST_WAIT_MS`. It still calls `onNoHost` once at that mark, then keeps looking every `HOST_SLOW_POLL_MS` (new, 1 s, also `slowPollMs` in the options) and on `load` and `pageshow`, and sends `game.ready` when the host appears, after which `onInit` arrives as usual. A host that grants no game method still ends the search, and `onNoHost` is never called twice.
- 3094667: `hostBootstrapScript` takes an optional `origin`. With it, the script installs nothing unless it runs in the top window of a document on exactly that origin, so a re-injection into a document the web view navigated to, or into an Android subframe, defines no host. A game host must pass it. Without it the script behaves as before, which keeps the mini-app shell's calls working. `HostBootstrapOptions` is exported from `./protocol`.

## 0.4.0

### Minor Changes

- 8995255: Add the `game.*` namespace for hosted games, beside the mini-app methods on the same envelope.

  - `./protocol` adds the `game.ready`, `game.start`, `game.phase`, `game.layout`, `game.haptic` and `game.over` notifications with their validators, the `game.init`, `game.pause`, `game.resume`, `game.sound`, `game.reset`, `game.restart` and `game.revive` events with `parseGameEvent`, `GAME_PROTOCOL` (delivered to the page in `game.init`) and `GAME_NOTIFY_METHODS`, the grant list for a game origin. `NOTIFY_METHODS`, the mini-app grant list, is unchanged and holds no game method, and `haptic.impact` keeps its three styles.
  - `./game` is the client a game page boots through. It exports `installPageGuard`, moved from the app's game channel: synthetic input, the clipboard and drags are dropped, and the clock, the dice and the timers are pinned. It no longer pins a host receiver, since the bootstrap already defines `window.skkuverse` non-writable.
  - `bootGame(handlers)` in `./game` installs the guard, looks for the host every 50 ms for up to 10 s (Android can run the first bootstrap on a document it replaces), sends `game.ready`, refuses `start()` until `game.init`, hands the host's events to `onPause`, `onResume`, `onSound`, `onReset`, `onRestart` and `onRevive`, calls `onAudioUnlock` on every real press, and reports through `start`, `phase`, `layout`, `haptic` and `over`. It installs no visibility handler: pausing is the host's call.
  - `./testing` holds `createFakeHost`, a stand-in for the app's game host that runs the real `hostBootstrapScript`, records what the page posts and sends events; `checkGameContract` and `assertGameContract`, which name each rule a page broke (`every-message-parses`, `first-message-ready`, `no-start-before-init`, `start-before-over`, `one-over-per-run`); and `BOUND_FIXTURES`, the pinned bound points of wave-run and subway-typing.
  - `@skkuverse/miniapp/fixtures/bounds.json` publishes the same points as plain JSON, which a CommonJS build can `require` and an ES module imports `with { type: 'json' }`.

## 0.3.0

### Minor Changes

- 4e250d4: Add `share.open` and `share({ url, text })`. In the app it opens the native share sheet. In a browser it uses Web Share, then falls back to copying the link, and resolves `'shared'`, `'copied'`, `'cancelled'` or `'failed'` so the page can say what happened.

## 0.2.1

### Patch Changes

- 61ba9f0: Outside the app, `MiniappRoot` sets `--sv-safe-*` and `--sv-inset-*` to the browser's `env(safe-area-inset-*)` instead of zero, so a page allowed in browsers still clears the notch in Safari.
- Updated dependencies [61ba9f0]
  - @skkuverse/ui@0.1.1

## 0.2.0

### Minor Changes

- daee654: Replace the v1 message set with one envelope for notifications, requests, responses and events, and add the parts every miniapp needs:

  - `MiniappRoot` wraps every miniapp. It blocks plain browsers by default with an "open in the skkuverse app" page, and `browser="allow"` opts out. The hooks throw outside it.
  - The app injects `window.skkuverse` with capabilities, the viewport and `receive`. `isInApp()` now means that object is present.
  - Safe areas come in two layers, `safeArea` and `contentSafeArea`, as `--sv-*` CSS variables and through `getViewport()`, `onViewportChange()` and `useViewport()`.
  - Miniapps declare their shell in `public/skkuverse.json`, and `setShell()` changes it mid-session.
  - `MapButton` moves to `@skkuverse/miniapp/react/ui`, so `./react` no longer imports `@skkuverse/ui`.
  - `./protocol` exports the parser, the manifest parser and the host scripts for the app and the server.

  Breaking: the v1 message types, `postToApp` and the `bridge.actions` capability derivation are gone.
