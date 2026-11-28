---
title: Miniapp Bridge Protocol
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-29
audience: public
---

# Miniapp bridge protocol

> How a miniapp or game page and the skkuverse app talk, which methods a page may send and what unlocks each, what shell the app draws around a page, and where a page may put its content. For anyone building a miniapp or a game, or changing the app's mini-app shell or game host.

## Overview

A miniapp is a web page the app opens in a `react-native-webview`. The two sides agree on these things, all defined in `packages/miniapp/src/protocol/`. That module has no DOM, no React and no dependencies, so the app imports it from npm. skkuverse-server is CommonJS and `./protocol` has a `default` export condition, so the server can `require` it. It has not switched to it yet, and keeps a hand-copied manifest parser.

| Part | File | What it defines |
| --- | --- | --- |
| Methods | `methods.ts` | The registry, `METHODS`: every method a page may send, what unlocks it, and what it may carry |
| Messages | `messages.ts` | Notifications, requests, cancellations, acks and responses, and the parser the app runs on every message |
| Events | `events.ts` | What the host sends a page, and the parser for one |
| Capabilities | `capability.ts` | The capability names a manifest declares, and the three states a host reports for each |
| Shell | `shell.ts` | What a miniapp declares in `public/skkuverse.json`, and what `shell.set` may change |
| Viewport | `viewport.ts` | Safe-area insets and the `--sv-*` CSS variables |
| Host object | `host.ts` | `window.skkuverse`, and the two scripts the app injects |

Pages use the SDK, `@skkuverse/miniapp`, and never touch the channel directly. Every call is a method of a domain, such as `Haptic.impact()` or `Link.open()`, and each domain has an `isSupported()`. The SDK holds every call to what the host serves before any message leaves the page, and throws a `MiniappError` otherwise, outside the app too, so a page checks `isSupported()` before it draws the button that makes the call. `isSupported()` means callable now: it is true only once `App.ready()` has resolved and the host grants the call. A game page is the same kind of page with the `game` presentation, which changes only the bar the app draws over it ([Games](#games)).

The app's generic `/webview` screen, which hosts skkuverse-web, speaks the older `@skkuverse/bridge` message set. That is a separate channel and this document does not cover it.

## Rules both sides follow

1. **A notification has no answer.** A page never waits on one and never assumes one was handled.
2. **Detect features instead of guessing versions.** A page offers a feature only when its domain's `isSupported()` is true, which it is only when `App.ready()` has resolved and the host reports the capability as `granted`. It never reads a user agent or an app version to decide.
3. **Grants follow the manifest.** A method needs a capability the page's manifest declares, and the app grants it from the manifest the registry holds, never from the page. A few methods need none, because the app serves them to any page it hosts. `grantState(entry, page)` says `granted`, or why not. The app answers a request it does not grant with that state as the error code, and drops a notification.
4. **Parse everything.** The app runs `parseMessage` on every message, and holds it and its params to the registry's limits in UTF-8 bytes. Anything malformed is dropped without a word. A request is the exception: it is returned whatever its method, so the app can answer `unsupported`, `not_declared` or `invalid_params`. Its `params` are what the method's guard rebuilt, or null when the method is unknown or the guard refused them, so the app never reads an object the page made. A request over its limit is dropped like a notification, because the SDK refuses one before it leaves the page.
5. **The SDK refuses first.** Before any message leaves the page, the SDK throws `not_ready` until `App.ready()` resolves, then `not_declared` or `unsupported` for a call the host does not grant, then `invalid_params` for params that are over the method's limit, cannot be serialized or fail the method's guard. What the host receives is the params the guard rebuilt. An expected outcome is a result, never an error: the SDK throws only for a call that could not have worked.
6. **The host holds events until the page says `app.ready`.** Every event the app sends before it hears `app.ready` waits, and is delivered in order when it arrives, so a page that is still rendering misses none. An ack and a response are not events and are never held.
7. **A request gets an ack, then exactly one response.** The ack says the host took the request, and the response is its answer. [What the host owes a request](#what-the-host-owes-a-request) gives the clocks.

## Messages

Page to app goes through `window.ReactNativeWebView.postMessage(JSON)`. App to page goes through `window.skkuverse.receive(JSON)`, which the app calls with `injectJavaScript`.

| Kind | Direction | Shape |
| --- | --- | --- |
| Notification | page → app | `{ method, params }` |
| Request | page → app | `{ id, method, params }`, acked once, then answered by exactly one response |
| Cancel | page → app | `{ cancel: { id } }`: the page no longer wants the answer to request `id` |
| Ack | app → page | `{ ack: { id } }`: the app took request `id` and has started on it |
| Response | app → page | `{ id, ok: true, result }` or `{ id, ok: false, error: { code, message, data? } }` |
| Event | app → page | `{ event, data }` |

Error codes are <!-- docs-gen:begin error-codes -->`unsupported`, `not_declared`, `not_ready`, `invalid_params`, `timeout`, `cancelled`, `busy`, `rate_limited`, `backend` and `internal`<!-- docs-gen:end error-codes -->.

### What the host owes a request

A request waits in two stages, and the host owes the page one thing in each.

1. **An ack within the ack window.** The host sends `{ ack: { id } }` once it has accepted the request. Accepted means the message parsed, the page is granted the method, the params passed the guard and the host is starting the work. The window is `ACK_TIMEOUT_MS`, <!-- docs-gen:begin ack-window -->2 s<!-- docs-gen:end ack-window -->, counted from the send. The bridge between the page and the app is local, so the window covers a busy app and not a network.
2. **Exactly one response before the method's timeout.** The response carries the result, or an error whose code says why. The method's `timeoutMs` counts from the ack.

A host that refuses a request sends the response and no ack: `unsupported`, `not_declared`, `invalid_params`, `busy` or `rate_limited`. A request that fails after the host started on it gets the ack first, then a `backend` or `internal` response.

The page's side of the same two clocks:

| What the host does | What the request does |
| --- | --- |
| Acks, then answers in time | Resolves with the result, or rejects with the code of the error |
| Refuses with a response and no ack | Rejects with the code of the error at once |
| Acks and never answers | Rejects with `timeout`, `timeoutMs` after the ack, and posts a cancel |
| Never acks and never answers | Rejects with `internal` when the ack window ends, because the host never took the request, and posts a cancel |
| Answers without an ack | Settles on the response. A host owes the ack, but a missing one is not an error when the answer comes |
| The page's `signal` aborts | Rejects with `cancelled`, and posts a cancel |

An ack after the response, a second ack, and an ack for a request that has already ended change nothing: the SDK counts the method's timeout from the first ack only. Any ack or response that comes after the page has stopped waiting is dropped.

A method whose `timeoutMs` is null has no `timeout` row. That is `ads.showRewarded` alone, and a test pins it. Once the host acks it, the page waits for the one response or for its `signal`, because the ad is full screen and the page is hidden while it runs, so no clock in the page measures it, and one that fired would void an ad the player watched.

A `timeout` means the host acked the request and may still finish it. An `internal` at the end of the ack window means the host never acked it. A host can also send its own `internal` response, after an ack.

#### When the page gives up

A page stops waiting in three ways: its `signal` aborts, the ack window ends with no ack, or the method's timeout ends after the ack. Each rejects the request and posts `{ cancel: { id } }`, so the host never works for a page that has gone. The host holds up its side:

- **A request it has not started is dropped.** A cancel can reach the host before the host gets to the request, for example when its queue is busy, which is the case the ack window exists for. The host remembers a cancelled id, so a request that arrives late for it is dropped: no ack, no answer, no work. For `ads.showRewarded`, started means the ad is showing. A cancel that arrives before then drops the request, and no ad is shown for a page that has given up.
- **Work it has started is not undone.** The cancel abandons the wait and rolls nothing back. A callable that already ran stays run, so a `backend.call` the page gave up on may still have taken effect, and the page must not assume otherwise. An ad that has started showing is left to finish, because the player is watching it, and the host keeps its grant and records it as it would have, though the page that stopped waiting never hears of it.
- **It answers nothing for a cancelled request.** A response it sends is dropped by the SDK.

The cancel is a courtesy that the page cannot confirm. Nothing here replaces the host's own limits, such as `busy` while an ad is showing.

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
| `leaderboard` | `leaderboard.open` |
| `every-page`, no capability | `app.ready`, `app.close` and `app.interceptBack` |

<!-- docs-gen:end capability-table -->

The presentation is not a grant: it picks the bar the app draws over the page and unlocks no method. The `every-page` methods need no capability either: the app serves them to any page it hosts, whatever its manifest declares.

A page cannot detect an `every-page` method, because the host's capability map has no key for it. So the set is closed at protocol 3: a host that speaks protocol 3 serves every `every-page` method, and a test pins the three. A later method that every page may use takes a capability key of its own, which a page reads from the host map.

Every method a capability unlocks:

<!-- docs-gen:begin method-table -->

| Method | Capability | Kind | Params | Max params | SDK | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `haptic.impact` | `haptic` | notify | `{ style: 'light' \| 'medium' \| 'heavy' \| 'soft' \| 'rigid' \| 'error' \| 'success' }` | 2 KiB | `Haptic.impact()` | Tap the device's haptic engine |
| `link.open` | `link` | notify | `{ url, appUrl? }` | 2 KiB | `Link.open()` | Open a URL outside the page |
| `map.openPlace` | `map` | notify | `{ place }` | 2 KiB | `CampusMap.openPlace()` | Close the page and open the campus map on `place` (`[<kind>:]<placeId>`) |
| `miniapp.open` | `miniapp` | notify | `{ target }` | 2 KiB | `Miniapp.open()` | Open another registered miniapp: `<id>[/path]` |
| `share.open` | `share` | notify | `{ url, text? }` | 2 KiB | `Share.open()` | Open the app's share sheet on `url`, with `text` as the message above it |
| `analytics.track` | `analytics` | notify | `{ event, params? }` | 2 KiB | `Analytics.track()` | Record an analytics event through the app, beside the app's own events |
| `app.ready` | `every-page` | notify | none | 2 KiB | `App.ready()` | The page has rendered, and the host may deliver what it held back |
| `app.close` | `every-page` | notify | none | 2 KiB | `App.close()` | Close the page |
| `app.interceptBack` | `every-page` | notify | `{ enabled }` | 2 KiB | `App.ready()`, `App.subscribe()` | Say whether the page handles Android's back button itself |
| `shell.set` | `shell` | notify | `{ header?: 'opaque' \| 'overlay', statusBar?: 'light' \| 'dark', background? }` | 2 KiB | `Shell.set()` | Change the shell mid-session |
| `backend.call` | `backend` | request, 75 s | `{ fn, data? }` | 16 KiB | `Backend.call()` | Call one of the callables the manifest's `backend.functions` lists |
| `ads.showRewarded` | `ads.rewarded` | request, no timeout | `{ placement }` | 2 KiB | `Ads.showRewarded()` | Show a rewarded ad for `placement` |
| `leaderboard.open` | `leaderboard` | notify | none | 2 KiB | `Leaderboard.open()` | Open the app's native ranking screen |

<!-- docs-gen:end method-table -->

<!-- docs-gen:begin request-methods -->Two request methods exist<!-- docs-gen:end request-methods -->, `backend.call` and `ads.showRewarded`, sent by `Backend.call()` and `Ads.showRewarded()`. `backend.call` takes the larger limit because a callable's data can be a run's result with a trace of its input. The app's JS thread parses every message it accepts in full, so the limit is a ceiling chosen for that cost and not a figure the app measured. `backend.call` waits 75 s after its ack because Firebase's callable client gives up after 70 s, which lets the host's own `backend` error reach the page first. `ads.showRewarded` has no wait after its ack: the page waits for the response, as [What the app owes an ad](#what-the-app-owes-an-ad) requires of the app.

`link.open` tries `appUrl` first and falls back to `url` only when nothing on the device handles the scheme. An app that takes the scheme but ignores its path never reaches `url`: Instagram opens its home feed for `instagram://p/<shortcode>`. Leave `appUrl` off for a site whose https links its app already claims, Instagram included. The app hands the https address to the OS, which opens it in that app or in the browser. `Link.handleClick()` is the handler for an `<a href target="_blank">`: inside the app it cancels the click and opens the link through the app, and outside it leaves the anchor to the browser, which keeps middle-click, long-press and popup blockers working.

`Share.open()` has no browser fallback, and neither does any other domain: outside the app, or where the app does not serve `share`, it throws. A page that wants the browser's share sheet checks `Share.isSupported()` and calls `navigator.share` itself, from a tap, since browsers allow it only inside a user gesture.

`haptic.impact` takes <!-- docs-gen:begin haptic-count -->seven<!-- docs-gen:end haptic-count --> styles: `light`, `medium`, `heavy`, `soft` and `rigid` are impact taps, `error` is a short hard tap for a slip, and `success` is the notification pattern, for a moment that comes at most once a run. A game uses the same method, so a game that taps declares `haptic`.

`backend.call` names a callable in the manifest's `backend.functions`, and the host calls `callableName(id, fn)` for the page, which is `mini_<id with "-" as "_">_<fn>`. An id is `a-z`, `0-9` and `-`, and a function name has no `_`, so the last `_` splits the two and no two pairs share a name. The manifest check refuses a pair whose name passes 63 characters, the most a Cloud Functions name has.

`Backend.call(fn, data, { signal, timeoutMs })` resolves with what the callable returned. A refusal the callable decides, such as a score it finds implausible, is a value it returns, so the call resolves and the page reads it. The call rejects only when it could not complete:

| Rejects with | When |
| --- | --- |
| `not_declared` | The host does not list `fn` in the registry's `backend.functions`. It refuses before it calls anything, and sends no ack. Only the host can say so: a page holds no copy of the list |
| `backend` | The transport or the callable itself failed. `data.code` is the callable's own error code, such as `permission-denied` |
| `timeout`, `cancelled`, `internal`, `busy`, `rate_limited` | As for any request. `internal` at the end of the ack window means the host never took the call |

The result is typed `unknown`, not a generic. It crosses from a server, so the page narrows it with a guard or a parser before it reads a field, and a type argument would only be a cast the compiler cannot check. `timeoutMs` is the wait after the ack, and its default exceeds the callable client's own.

| Event | Data | SDK | Notes |
| --- | --- | --- | --- |
| `app.back` | none | `App.subscribe()` | The player pressed Android's back button, and the page decides what it means. Sent only while the page intercepts it |
| `app.visibility` | `{ visible: boolean }` | `App.subscribe()` | The page was hidden or shown, so a page that runs a clock pauses itself while it is hidden |
| `viewport.changed` | `Viewport` | `Viewport.subscribe()`, `useViewport()` | The safe-area insets changed |
| `ads.availability` | `{ placement, available }` | `Ads.subscribeAvailability()`, `Ads.isAvailable()` | An ad for `placement` is loaded and ready, or no longer is. Sent only to a page that declares `ads.rewarded` |

`App.subscribe(event, handler)` and `Viewport.subscribe(handler)` return the function that stops listening. They need no `App.ready()` to listen, and the first `app.back` subscriber sends `app.interceptBack` once `App.ready()` has resolved. The SDK checks an event's data before it reaches a handler and drops a malformed one, and a handler that throws does not stop the others: its error is rethrown on a microtask of its own.

### Rewarded ads

The page draws the offer and the app runs the ad. `Ads.showRewarded({ placement })` asks the app to show one, and the app decides the grant, so a page never claims a reward for itself. It resolves with an outcome, which is a result and not an error:

| Outcome | Meaning |
| --- | --- |
| `{ granted: true, rewardId }` | The player earned the reward. `rewardId` is an opaque string |
| `{ granted: false, reason: 'dismissed' }` | The player closed the ad before it earned the reward |
| `{ granted: false, reason: 'no_fill' }` | No ad was ready to show |
| `{ granted: false, reason: 'rate_limited' }` | Another ad was refused now: the app's own pacing, or the SDK, because an ad was already waiting |
| `{ granted: false, reason: 'unavailable' }` | This app cannot show the placement's ad, or holds no ad unit for it |

A page shows a reward only when `granted` is true, and never for a click, a decline or a rejection. Its own `granted` is display state and never proof: a script in the page can forge the SDK's outcome, and nothing in the page tells that object from the app's answer. A reward that matters is confirmed from the `rewardId` by a backend, as [What makes a `rewardId` count](#what-makes-a-rewardid-count) requires. The page hands `rewardId` to its own backend, for example in the `Backend.call` that submits a score. The SDK fails closed: an answer that is not exactly a grant with a `rewardId` of 1 to 512 characters, or a decline with one of the four reasons, rejects with `internal` and grants nothing. It rebuilds the outcome from those fields, so a field the app adds reaches no page. A second call while one is waiting on the app resolves `rate_limited` at once and posts nothing, so a double tap and a page that asks twice get one ad. The call rejects, with no outcome, for `busy` when the app is still showing an ad the page stopped waiting for, and for `cancelled` and `internal` as any request does. It never rejects with `timeout` or with the `rate_limited` error code: pacing is the decline. `signal` ends the wait, and [When the page gives up](#when-the-page-gives-up) says what the app does then.

**A placement is a label the page chooses**, matching `^[a-z][a-z0-9-]{0,31}$`, such as `revive` or `double-coins`. It is not an ad unit id, and the manifest does not declare placements. The app maps a placement to the ad unit it holds for the miniapp, and answers `unavailable` for a placement it has no unit for. The units and what they reward are configured outside this repository, as Apps in Toss sets an `adGroupId` in its console, so a list in the manifest would be a second copy that drifts from them. A page holds no ad unit id, so a production page and a test page differ in the host that serves them, not in their code.

**Availability.** The app preloads ads, so a page shows its offer only while one is ready. The app sends `ads.availability { placement, available }` once for each placement the page may offer, after `app.ready`, and again at every change. It sends `available: false` as soon as it starts to show an ad, and `true` once the next one has loaded. The SDK remembers the last value for each placement from the handshake on, so a page that asks late still learns it:

```ts
import { Ads } from '@skkuverse/miniapp';

declare function drawOffer(shown: boolean): void;

drawOffer(Ads.isAvailable('revive'));
Ads.subscribeAvailability('revive', (available) => drawOffer(available));
```

`Ads.isAvailable(placement)` is false until `App.ready()` has resolved and the app grants `ads.rewarded`. `Ads.subscribeAvailability` calls the handler at each change and not for the value the page already has, so a page reads `isAvailable` first. The ad ends the player's view of the page: the app sends `app.visibility { visible: false }` while it shows, so a game pauses and silences itself as it does for any hiding, and a game loop must not wait on `requestAnimationFrame` for the outcome.

#### What the app owes an ad

The page keeps no clock once the app has acked `ads.showRewarded`, so the app's side of the call is a set of rules and not a courtesy. The app:

1. **Acks on receipt**, before it loads or starts anything, so the ack window is never raced by ad loading.
2. **Sends exactly one response after the ack**, whatever happens to the ad: a grant, a decline or an error response. An ad that fails to load or to show ends as `unavailable` or `internal`, never as silence, because nothing in the page ends the wait.
3. **Refuses a concurrent show** with `busy` and no ack. It never shows two ads at once, and never grants for both.
4. **Paces rewarded ads per user and per miniapp across all placements**, so cycling placements gains nothing. It says so only as the decline `rate_limited`, never as the `rate_limited` error code.
5. **Treats a cancel as dropping only a request whose ad has not started showing.** An ad that has started stays: the app keeps its grant even when a cancel arrives, and records it.
6. **Remembers cancelled ids for the page session**, so a request that arrives after its cancel is dropped. A cancel for an id it never saw is recorded, and otherwise ignored.
7. **Records every grant outside the page, before it answers `granted: true`.** The record is what a backend checks a `rewardId` against.

#### What makes a `rewardId` count

A page can make up an id, replay one, or hand miniapp A's id to miniapp B, and a backend that believes any of those pays for an ad nobody watched. So the requirement is on both sides of the id, and it is stated here and not built here:

- A `rewardId` is single-use, and bound to the user, the miniapp id and the placement it was granted for.
- A backend accepts a `rewardId` only after it checks the app's record of the grant. An id the page made up, replayed or took from another miniapp finds no unused record for that user, miniapp and placement, and gains nothing.

The record, the check and the binding live outside this repository. The SDK cannot enforce them, and a test against the fake host cannot show that a production backend does.

The ad rules a page follows are in [the spec](miniapp-spec.md#ads). `@skkuverse/miniapp/game/ui` has the offer screen, [`createRewardedOfferScreen`](#the-screens-a-game-draws).

### The leaderboard

`Leaderboard.open()` opens the app's native ranking screen, with the `leaderboard` capability. It is a notification: the page sends it and forgets. While the ranking shows the page is hidden, so the app sends `app.visibility { visible: false }`, and `{ visible: true }` when the player comes back. That event is the only answer a page gets, and a page that already pauses on `app.visibility` needs nothing more.

It is not a request that resolves when the screen closes, because a request has a timeout and a player may stay on a ranking as long as they like. Any limit would reject a call whose screen is still open. `share.open` leaves the sheet's outcome to the player in the same way. The sort order and the unit of a ranking are configured outside this repository, and a page submits a score with `Backend.call`, never through the leaderboard.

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
- It rejects with `unsupported` when no host appears within `HOST_WAIT_MS`, <!-- docs-gen:begin host-wait -->10 s<!-- docs-gen:end host-wait -->, which is long enough for that late injection and bounds the wait of a page in a plain browser. A page that cannot wait that long passes a shorter `waitMs`.
- It never stops looking. After the rejection the SDK goes on, slowly, and when a host comes it does the handshake itself: it tells the host whether the page handles the back button, sends `app.ready`, and turns on every `isSupported()`, `useSupported()` and `onReadyChange` listener. A `ready()` call then resolves, and the host delivers what it held. Only one search runs. A call after a rejection takes over from it and waits `waitMs` again.
- Until it resolves, every other call throws `not_ready`, and every domain that sends a message reports `isSupported()` false. A button drawn on `isSupported()` or `useSupported()` therefore turns on when the handshake resolves, with no reload. `App.isSupported()` and `Viewport.isSupported()` are true as soon as the host object is there: the first is how a page learns it is in the app, and the second guards a read that needs no handshake.
- A call while the handshake is pending, or after it resolved, returns the same promise, and its `options` are ignored.
- One page makes one handshake. Callers share the promise, and `app.ready` goes out once.

Until the host hears `app.ready` it holds events, so a page that subscribes before it renders loses none.

`App.close()` sends `app.close`, and the host closes the page. It throws `not_ready` before the handshake, so a page draws its leave button on `App.canClose()`, which is true once `App.ready()` has resolved. `App.isSupported()` is true earlier, as soon as the host object is there.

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

A game is a page whose manifest says `presentation: "game"`. The page draws every screen: the game, and its start, pause and result screens. The app draws only its bar, which for a game is transparent and holds the close button. The presentation changes nothing else. It grants no method and adds none, so a game shares this envelope, the host object, the viewport and every method and event of any other page. A method a game uses, such as `haptic.impact`, needs the capability its manifest declares, as in any page ([ADR 0005](../decisions/0005-one-kind-with-declared-capabilities.md), D14).

A game has no wire of its own. What the app once drew for it, and the messages that drove that, are the page's now:

| A game needs to | It does |
| --- | --- |
| Say it can be shown | `App.ready()`, which sends `app.ready`, as every page does. `bootGame` calls it, and tells the page when the host connects with `onReady` |
| Pause when it is hidden | Subscribe to `app.visibility`. `bootGame` turns it into `onPause` and `onResume` |
| Stop its sound in the background | Silence on `app.visibility { visible: false }`, and play again on `true`. `bootGame` turns it into `onSilence` |
| Hear Android's back button | Subscribe to `app.back`. The first subscriber takes the button from the app, so the page offers a way out with `App.close()`. `bootGame` subscribes only when the page passes `onBack` |
| Draw its start, pause, result and ad-offer screens | `@skkuverse/miniapp/game/ui` |
| Tap the device | `Haptic.impact()`, with the `haptic` capability |
| Submit a score | `Backend.call()` to a callable of its own, with the `backend` capability. The callable decides, never the page: a ranked result is verified outside the page |
| Offer a reward for watching an ad, such as a continue | `Ads.showRewarded()`, with the `ads.rewarded` capability. The page grants the reward only for `granted: true`, and passes the `rewardId` to its callable |
| Open the ranking | `Leaderboard.open()`, with the `leaderboard` capability. The page is hidden meanwhile, so it pauses on `app.visibility` |

The page also keeps its own best score and its own sound switch. The app holds neither for a game, and no method stores them, so where a page keeps them is its own choice.

### Versions

`window.skkuverse.protocol` is the envelope's version, `PROTOCOL_VERSION` in `packages/miniapp/src/protocol/messages.ts`, and it is the only version. There are no game versions and no table of host releases. A page asks whether the host serves a capability, which a domain's `isSupported()` answers from the host object, and a host that lacks one reports `unsupported` where an older version number could only be guessed at.

### Booting a game

```ts
import { bootGame, installPageGuard } from '@skkuverse/miniapp/game';

declare const loop: { pause(): void; resume(): void };
declare const screens: { showPause(): void; hidePause(): void; showResult(): void };
declare function silence(silent: boolean): void;

bootGame({
  onPause: () => loop.pause(),
  onSilence: (silent) => silence(silent),
  onBack: () => screens.showPause(),
});
```

`bootGame` is the first thing a game's entry calls. In order, it:

1. Installs the page guard (`installPageGuard`, which a page may also call alone): an input event a script dispatched never reaches the game, the clipboard, drags, the long-press menu and an iOS pinch are blocked, and the clock, the dice, the timers and `requestAnimationFrame` are pinned. `window.skkuverse` needs no pin, because the bootstrap defines it non-writable.
2. Subscribes to `app.visibility`, and to `app.back` when the page passes `onBack`. A hiding calls `onSilence(true)` and then `onPause()`, once however many times the app says it. Showing the page again calls `onSilence(false)` and then `onResume()`.
3. Calls `App.ready()` one microtask later, so a handler may name anything the entry module declares below the `bootGame` call. `App.ready()` sends `app.ready`, and the host delivers what it held. A handshake that breaks surfaces as an error. When no host appears within `HOST_WAIT_MS` the page plays on its own, as in a browser, and `bootGame` says nothing. The SDK goes on looking, and a host that comes later is connected: the handlers then hear what it held.

A handler that throws does not keep the next from running: each runs on its own, and its error surfaces on a microtask. `bootGame` returns the function that stops it and its search for the host, for tests and hot reloads.

A microtask is later than the entry's own code and earlier than a top-level `await`. An entry module that awaits something before the declarations a handler names has not run to its end when `app.ready` goes out, and the host's held events reach a handler that names a binding which does not exist yet. Waiting longer does not help: in Chromium the browser fires `DOMContentLoaded` and `load`, and runs a zero-delay timer, while such a module is still suspended. Declare what the handlers name above the `await`, or call `bootGame` after it.

The page decides what each callback means for its run. `onResume` runs after every hiding, including one that found the run already paused by the player, so it resumes only a run the hiding paused, or leaves the run paused behind the pause screen until the player taps. Sound follows `onSilence` either way, because a game that is in the background must be silent at once and audible on return, whether or not its run resumes.

A game reads its safe area the way a miniapp does. The host's bootstrap sets `--sv-inset-*` on `<html>` before the page's script runs, and updates them on `viewport.changed`, so CSS needs nothing from `bootGame`:

```css
#stage { position: fixed; inset: 0; padding: var(--sv-inset-top) var(--sv-inset-right) var(--sv-inset-bottom) var(--sv-inset-left); }
```

A canvas sized in script reads the same numbers from `Viewport.get()` and follows `Viewport.subscribe()`.

### The screens a game draws

`@skkuverse/miniapp/game/ui` holds the start, pause, result and rewarded-offer screens, in plain DOM with no framework, so a page that does not import it pays nothing for it. Each function takes the text and colors the game wants and returns a screen:

```ts
import { App } from '@skkuverse/miniapp';
import { createPauseScreen, createResultScreen, createStartScreen } from '@skkuverse/miniapp/game/ui';
import '@skkuverse/miniapp/game/ui/style.css';

declare function startRun(): void;
declare function resumeRun(): void;

const start = createStartScreen({ title: 'Wave run', subtitle: 'Tap to jump', startLabel: 'Start', onStart: startRun });
const pause = createPauseScreen({
  title: 'Paused',
  resumeLabel: 'Resume',
  onResume: resumeRun,
  secondary: [{ label: 'Leave', onPress: () => App.close(), available: App.canClose }],
});
const result = createResultScreen({ title: 'Game over', scoreLabel: 'Score', restartLabel: 'Play again', onRestart: startRun });

start.show({ best: 'Best 1,240' });
result.show({ score: '1,234', best: 'New best!', stats: [{ label: 'Time', value: '0:42' }] });
pause.hide();
```

A screen is a modal dialog named by its title and described by its body. `show()` focuses its primary button, Tab and Shift+Tab stay on its buttons while it is visible, and `hide()` or `destroy()` gives focus back, so a screen reader reads it as it opens and the buttons work from a keyboard. Focus goes back to where the player had it before the screen, or to the page's focus before any screen if that screen has since been hidden, and to the body if the page had none. A key pressed with nothing focused does not reach the game while a screen is visible. Every value is text the page has already formatted, drawn as text and never as markup. A pointer, mouse, touch, click or key event on a screen never reaches the page behind it, so a button does not also jump the game. A screen keeps inside `--sv-inset-*`, and moves only where `prefers-reduced-motion` is `no-preference`. It sits at the largest `z-index`, so no canvas or overlay the page draws can cover it.

Each screen takes up to three `secondary` actions, drawn in order below its primary button: `{ label, onPress, available? }`, for a way out such as Leave, the sound switch or a ranking. A fourth throws a `RangeError`. A screen asks `available()` each time it is shown and draws the button only when it returns true, so pass `App.canClose` or a domain's `isSupported`, and a button whose call would throw is never drawn. When the host connects while a screen is up, call `refresh()` on it, which `bootGame`'s `onReady` is for:

```ts
import { App } from '@skkuverse/miniapp';
import { bootGame } from '@skkuverse/miniapp/game';
import { createPauseScreen } from '@skkuverse/miniapp/game/ui';

const pause = createPauseScreen({
  title: 'Paused',
  resumeLabel: 'Resume',
  onResume: () => pause.hide(),
  secondary: [{ label: 'Leave', onPress: () => App.close(), available: App.canClose }],
});
bootGame({ onPause: () => pause.show(), onReady: () => pause.refresh() });
```

`createRewardedOfferScreen` is the offer to watch an ad. It names the reward before the player presses anything, and has a watch button and a decline button. It is wired to `Ads` by the page, because `./game/ui` imports no SDK:

```ts
import { Ads } from '@skkuverse/miniapp';
import { createRewardedOfferScreen } from '@skkuverse/miniapp/game/ui';

declare function continueRun(): void;
declare function showResult(): void;

const offer = createRewardedOfferScreen({
  title: 'Keep going?',
  reward: 'Watch a short ad to continue from where you crashed.',
  watchLabel: 'Watch an ad',
  declineLabel: 'No thanks',
  unavailableLabel: 'No ad is ready right now.',
  available: () => Ads.isAvailable('revive'),
  onWatch: async () => {
    offer.hide();
    try {
      const outcome = await Ads.showRewarded({ placement: 'revive' });
      if (outcome.granted) continueRun();
      else showResult();
    } catch {
      // A rejection is no grant. The player still needs a screen.
      showResult();
    }
  },
  onDecline: () => {
    offer.hide();
    showResult();
  },
});
Ads.subscribeAvailability('revive', () => offer.refresh());
```

`reward` is required and an empty one throws, because an offer that does not say what the player gets breaks the ad policy. The watch button is disabled while `available()` is false, and the screen says `unavailableLabel` instead of leaving the player with a dead button. The decline button is always there and always on. Nothing here plays an ad: only a press on the watch button calls `onWatch`. A press turns the watch button off until the screen is shown again. `refresh()` does not turn it back on, so a double tap asks for one ad, and the availability events that come while the ad runs let no second tap through. The `unavailableLabel` sits in a polite live region that is on the page while the screen shows, so a screen reader announces it when the ad goes away. The rules for where a page offers an ad are in [the spec](miniapp-spec.md#ads).

The screens take their sizes, radius, text and default colors from `@skkuverse/tokens`. A game gives its own with `colors` (`ink`, `softInk`, `fill`, `accent`, `accentInk` and `scrim`, any CSS color), which sets a custom property on the screen. The secondary buttons take theirs from `ink` and `softInk`, so they suit a dark card as well as a light one. The stylesheet is a file the page imports once, `@skkuverse/miniapp/game/ui/style.css`, because the game headers allow no inline `<style>` (G4 and G5). The game's build emits it beside its own CSS.

### Testing a game

`@skkuverse/miniapp/testing` is for tests, never for a page:

- `createFakeHost()` stands in for the host. It is built from one manifest, the handlers for the requests it answers, and the failures it plays. It speaks the app's wire: the page posts a JSON string to `window.ReactNativeWebView.postMessage`, and every ack, answer and event reaches the page as the JSON `window.skkuverse.receive` takes, the string `hostDeliverScript` delivers. It defines `window.skkuverse` and the CSS variables by a call, where the app injects `hostBootstrapScript` as a string, so the host runs under `default-src 'self'` with no `unsafe-eval`, and a test holds what it defines to what the script defines. It records what the page posts, holds every event until the page sends `app.ready`, and sends events (`visibility()`, `back()`, `setViewport()` and `send()`). A message the page may not send is logged and acted on by nothing, as the app drops it: a page that still posts a `game.*` message gets no answer, and a request for one is answered `unsupported`. It needs a `window`, from a browser, jsdom or a test's own stub.
- `@skkuverse/miniapp/testing/firebase` is a second, optional entry with `firebaseEmulatorBackend()`, a `backend.call` handler that calls the callables on a running Firebase Functions emulator. It imports no package.
- `checkGameContract(host.log)` and `assertGameContract(host.log)` hold a page to the contract and name each rule it broke, listed below.
- `BOUND_FIXTURES` are the pinned bound points of the ranked games, which the games' bound tests and tests outside this repository both assert. They are also published as plain JSON, `@skkuverse/miniapp/fixtures/bounds.json`, for a CommonJS consumer: `require` it, or `import` it `with { type: 'json' }` from an ES module.

The contract's rules, by the name `checkGameContract` reports:

<!-- docs-gen:begin contract-rules -->

- `every-message-parses`: each message the page posts parses as one the app accepts, a notification or request of a method in the registry whose params its guard keeps, or a cancellation.

<!-- docs-gen:end contract-rules -->

### What a fake host is built from

`createFakeHost` takes one options object. A page is tested against the hosts and failures it will meet without the real app:

```ts
import { CallableError, createFakeHost, IPHONE_VIEWPORT } from '@skkuverse/miniapp/testing';

let grants = 0;
const host = createFakeHost({
  // What the registry holds for the page: a manifest `parseManifest` returned fits, and so does this much of one.
  manifest: {
    id: 'wave-run',
    presentation: 'game',
    capabilities: ['backend', 'ads.rewarded', 'leaderboard'],
    backend: { kind: 'firebase', functions: ['submit'] },
  },
  // How the host answers each request method, typed by the method's params and result.
  handlers: {
    'backend.call': ({ fn, data }) => {
      if (typeof data !== 'object' || data === null) throw new CallableError('invalid-argument');
      return { fn, accepted: true };
    },
    'ads.showRewarded': ({ placement }) => ({ granted: true, rewardId: `test-${placement}-${++grants}` }),
  },
  // What the host does to a request method instead of answering it.
  failures: { 'backend.call': 'busy' },
  adsAvailable: { revive: true },
  viewport: IPHONE_VIEWPORT,
});
host.install();

host.fail({ 'backend.call': 'rate_limited' }, { once: true });
host.resetFailures();
host.dispose();
```

- `manifest` has the fields of a v3 manifest the host reads: `id`, `presentation`, `capabilities` and `backend`, each with a default: an id of its own, a game, no capability and no backend. The host derives the injected capability map from it: a capability is `granted` when the manifest declares it and the host supports it, `unsupported` when it declares it and `unsupported` names it, and `not_declared` otherwise, so `not_declared` wins when both apply. `createFakeHost` throws for a manifest the parser would refuse: `backend` goes with `backend.kind` `firebase` and with nothing else. For `firebase`, a `backend.call` may name only a function in `backend.functions`, and the host refuses any other name with `not_declared` and no ack, as the app does. Handlers and failures never grant a capability: a page that did not declare `backend` meets `not_declared` whatever `handlers['backend.call']` does.
- `handlers` is keyed by request method names from `METHODS`, and a name that is not one throws. A handler gets the request's params as the method's guard rebuilt them, and a second argument, `{ id }`, the manifest's. It returns the response's `result`, and may be async. A request with no handler is acked and then answered `null` for `backend.call`, and `{ granted: false, reason: 'unavailable' }` for `ads.showRewarded`.
- `failures` is keyed the same way, and its values are the rows of the table below. It changes only the method it names.
- `unsupported` names declared capabilities the host cannot serve, which a page meets as `unsupported`.
- `viewport` defaults to all zeros. `IPHONE_VIEWPORT` is the app's shell on an iPhone, with its status bar, header and home indicator.
- `hostDelayMs` is how long after `install()` the host appears. A page that booted first meets the host late, as Android's WebView can after a slow load: `App.ready()` gives up with `unsupported` after its wait (`HOST_WAIT_MS`), goes on looking, and finishes its handshake when the host comes, and `MiniappRoot` lifts its browser gate with no reload. `Infinity` is a host that never appears, as in a plain browser. A delay is `Infinity` or 0 to 2147483647 ms, and `createFakeHost` throws a `RangeError` naming the field for any other value, since `setTimeout` would fire at once.

Three features have host-side rules, and the fake host plays them:

- `backend.call`: throw `CallableError(code)` from the handler to fail as a callable that threw does. The page's call rejects with `backend` and `data.code` set to `code`. Any other error is answered `internal`, as an ad script that throws is.
- `ads.showRewarded` returns the outcome of each ad: a grant with a new `rewardId`, since the app never repeats one, or a decline. A script that throws or rejects is answered `internal`. `adsAvailable` is the availability the host sends when the page is ready, for a page that declares `ads.rewarded`, and `send('ads.availability', { placement, available })` changes it later. For a placement named `true`, the host also sends `available: false` as its ad starts showing and `true` once the ad ended, as the app does when the next one has loaded, so a page sees its offer turn off and on. It sends no `true` after an ad that ended `no_fill`, because none was ready. The host refuses a concurrent `ads.showRewarded` with `busy` and no ack, and never grants for two ads at once, and `rate_limited` named as an error for `ads.showRewarded` throws, because pacing is a scripted decline. `grants` lists each grant the host issued, recorded before the host answered, so a test can check that the `rewardId` a page hands its backend is one the host issued. A grant stays in the list when the page cancelled after the ad started. A test ad id never appears: the page names a placement and the host holds the unit.
- `leaderboardOpen` and `closeLeaderboard()` stand for the ranking screen. When the page sends `leaderboard.open`, the host hides the page (`app.visibility { visible: false }`), and `closeLeaderboard()` brings the player back (`{ visible: true }`). A second `leaderboard.open` while the ranking is open does nothing.

To run a page against a real backend, pass the emulator handler. It POSTs `{ "data": … }` to `http://<host>:<port>/<projectId>/<region>/<callableName(id, fn)>`, the callable protocol of [Firebase](https://firebase.google.com/docs/functions/callable-reference), and resolves the response's `result`. An `error` response becomes a `CallableError` whose code is the status as Firebase's client names it (`PERMISSION_DENIED` is `permission-denied`), and an emulator that is not running is `unavailable`. It uses `fetch`, not the `firebase` package:

```ts
import { createFakeHost } from '@skkuverse/miniapp/testing';
import { firebaseEmulatorBackend } from '@skkuverse/miniapp/testing/firebase';

createFakeHost({
  manifest: { id: 'demo', presentation: 'game', capabilities: ['backend'], backend: { kind: 'firebase', functions: ['echo'] } },
  handlers: { 'backend.call': firebaseEmulatorBackend({ projectId: 'demo-skkuverse', region: 'us-central1' }) },
}).install();
```

The host also enforces the grants it reports. A request for a method whose capability is not `granted` gets an error response whose code is the state, `not_declared` or `unsupported`. A request that names a method the registry does not list, or a notify method, gets `unsupported`, and a request whose params fail the guard gets `invalid_params`. Each of these refusals is a response with no ack, and every other request is acked before it is answered.

<!-- docs-gen:begin failure-modes -->

| Failure | What the page sees |
| --- | --- |
| `ErrorCode` | The request rejects at once with a `MiniappError` whose `code` is the failure. The host acks it first, except for a refusal (`unsupported`, `not_declared`, `invalid_params`, `busy` and `rate_limited`). `timeout` is the exception, below. `ads.showRewarded` paces ads with a `rate_limited` decline and never the error code, so naming it there throws. |
| `'timeout'` | The host acks the request and never answers, so it rejects with `timeout` after its own `timeoutMs`, the method's by default, counted from the ack. `ads.showRewarded` has no timeout, so its page waits until its `signal` aborts. |
| `'dropped'` | The host never takes the request: no ack and no answer. It rejects with `internal` after `ACK_TIMEOUT_MS`, whatever its own `timeoutMs`. |
| `{ slowMs: number }` | The host acks the request, then answers after the given milliseconds with the request's handler result. An ad starts showing after the delay, so a cancel before then drops it. |
| `{ lateMs: number }` | The host takes the request after the given milliseconds: no ack until then. If the page gave up first and cancelled, the host drops the request and does nothing for it. |

<!-- docs-gen:end failure-modes -->

A `cancel` the page sends is logged and remembered, and the host answers nothing for that request: not a response it was about to send, such as the outcome of an ad. `{ lateMs }` shows the case the ack window is for, a request the host reaches late. If the page cancelled before then, the host drops the request and nothing it would have done happens, so a test can check that no ad is shown after the page gave up.

`fail(failures, { once })` layers failures over the ones passed at creation. The newest override of a method wins, a `once` override answers the next request to its method only, and `resetFailures()` drops every override. Every message the host sends is logged with the JSON that crossed, so a test can assert the envelope itself: the host logs each ack as the event `ack` and each answer as the event `response`.

## Outside the app

`MiniappRoot` blocks a plain browser by default. It renders a full-screen "스꾸버스 앱에서 열기" page linking to `https://skkuverse.com/p/m/<id>`. <!-- conventions:allow-korean: the gate's button label, quoted as product copy --> That universal link opens the app when it is installed and shows the store links otherwise. A miniapp opts out with `browser="allow"`. On localhost and private addresses, or with `dev`, it never blocks and shows a small banner instead.

The gate is presentation, not protection. The page's HTML and JavaScript are public by nature. Anything that must not be reachable from a browser needs a server check.

## Related

- [architecture](../explanation/architecture.md): how the SDK, the app and the server fit together
- [0001-sdk-distribution](../decisions/0001-sdk-distribution.md): why this is an npm package
- [0002-miniapp-protocol-shell-viewport](../decisions/0002-miniapp-protocol-shell-viewport.md): why this protocol, manifest and viewport
- `skkuverse-app/docs/decisions/0006-miniapp-webview-push-architecture.md`: the origin gate
- `skkuverse-server/docs/reference/miniapps-api.md`: the registry and the manifest merge
