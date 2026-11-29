---
title: One Kind of Miniapp With Declared Capabilities
type: adr
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-29
audience: public
---

# ADR 0005. One kind of miniapp with declared capabilities

> Games and miniapps become one kind of package. Each declares, in one manifest, which bar the app draws over it, which capabilities the host may grant it and which backend it calls. For anyone changing the protocol, the SDK, the manifest, the CLI or a contract runner.

## Status

accepted (2026-11-28)

It supersedes [ADR 0003](0003-spec-checker-in-this-repository.md) and [ADR 0004](0004-run-miniapp-contracts-in-a-browser.md) where they split the contract runners, and [ADR 0002](0002-miniapp-protocol-shell-viewport.md) where it says the manifest changes presentation only. Each of the three carries an amendment that points here.

## Context

A game and a miniapp are two kinds of package. They share the id namespace, the message envelope, the CLI and the spec. Everything that grants trust is separate, as the spec's [Kinds](../reference/miniapp-spec.md#kinds) section lists: the folder (`apps/` or `games/`), the host (`*.mini.skkuverse.com` or `*.game.skkuverse.com`), the Pages project, the registry and its origin list, and the methods the app grants (`NOTIFY_METHODS` or `GAME_NOTIFY_METHODS`).

The split comes from skkuverse-app's ADR 0021, which moved games onto their own origins under the rule that trust is per kind. No origin list, registry or grant is shared, so a mistake in one list cannot hand a game the methods a miniapp holds. This repository followed the split. [ADR 0003](0003-spec-checker-in-this-repository.md) shipped the game contract as a package of its own, and [ADR 0004](0004-run-miniapp-contracts-in-a-browser.md) kept it on happy-dom when miniapps moved to Chromium. G1 to G5 and N6 are spec rules for games only, N1 to N5 and B1 are for miniapps only, and two runners report in two formats.

Three things changed.

1. **Games will have backends.** G3 says a game calls no server. Games now need backends of their own, as a miniapp has one under N4 or B1.
2. **Pages need answers.** A rewarded ad and a backend call both return a result. The channel carries requests, but `RequestMethods` in `packages/miniapp/src/protocol/messages.ts` is empty. A game's one reward, a revive, arrives as the host event `game.revive`, after an ad the host drew and ran.
3. **No compatibility path is needed.** The owner builds every miniapp and the app, so the SDK keeps no path for pages built against `0.4.x`.

With backends and rewards in both kinds, two kinds would mean each capability designed twice: two grant lists, two error models, two runners and two templates.

## Decision

A miniapp is one kind of package. Its manifest names a `presentation`, `shell` or `game`, which picks the bar the app draws over the page (D14). The Apps in Toss web SDK 3.x also runs every app on one platform, with a field that says which type of app a page is. No grant follows the presentation. The host grants each page the capabilities its own manifest declares, and nothing else. That rule follows Chrome extension `permissions` (D4), not Apps in Toss. Apps in Toss declares only six OS permissions in its config: clipboard, geolocation, contacts, photos, camera and microphone. A page there can always call ads, haptic, share and the leaderboard, and only the host version gates them.

The decisions are numbered so that later changes can cite them, as "ADR 0005, D6".

### D1. The page draws the rewarded-ad offer

`Ads.showRewarded()` is one API for every presentation. The page draws the offer and names the reward. The host runs the ad and decides the grant, and the call resolves with the outcome.

Today a revive is host UI. The host draws the offer, runs the ad and sends `game.revive`, so the only reward is a revive and only a game gets one. When the page draws the offer, any page can offer any reward, and the design stays with the page, as ADR 0002 kept the shell with the miniapp. The grant stays with the host, so a page never asserts a reward. In Meta Instant Games, a game likewise grants a rewarded-ad reward only when the ad's `showAsync()` resolves. The host event `game.revive` goes away. `GameOver` reports the reward ids the page redeemed during the run, in place of `revives` and `revivesLeft`.

### D2. Every package lives under `apps/<id>`

`games/` goes away. The CLI reads the presentation from the manifest, not from the folder.

Today the folder is the kind, so a package cannot change kind without moving, and the CLI scans two roots. G1 exists only to keep an id unique across the two folders, and one folder makes the file system do that. The host suffix and the headers `ship` writes are derived from `presentation` and `backend`, so a package that keeps its presentation deploys to the same host with the same headers. `./game` stays an entry of its own, so a `shell` page bundles no game code, as the Apps in Toss web SDK 3.x keeps its game type out of the page bundle.

### D3. The SDK groups calls by domain

The SDK exports one namespace per domain, such as `Haptic.impact()`, `Backend.call()` and `Ads.showRewarded()`. Each domain has `isSupported()`.

Wire methods are already named `<namespace>.<verb>` (ADR 0002). Today's flat functions, such as `haptic()`, `openUrl()` and `GameClient.haptic()`, hide that mapping. A namespace that mirrors the wire name takes a reader from a call to its method and its capability with no lookup. The Apps in Toss web SDK 3.x groups its calls by domain, and the Microsoft Teams JavaScript client library gives each capability its own `isSupported()`.

### D4. The host trusts only the registry's copy of the manifest

The manifest stays in the package as `public/skkuverse.json`, where the author writes it. The host grants capabilities only from the copy the registry holds. A page bundle can never grant itself a capability.

The `capabilities` and the `backend` in the registry's copy, `functions` and `origins` included, must come from a source that a page deploy cannot change. Whoever can deploy a page can change every file it serves, `skkuverse.json` included. Under ADR 0002, skkuverse-server fetches that file from the page's origin and merges it into what the registry serves. That fetch must not supply either field unless this rule holds for what it reads. How a manifest reaches the registry is decided outside this repository.

The author declares a capability next to the code that uses it, and `check` reads both together. Chrome extensions under Manifest V3 follow the same rule. An extension calls only the APIs its packaged manifest declares in `permissions`, and the browser enforces that list, not the extension's scripts.

### D5. The envelope keeps its shape and gains `cancel`

Messages stay notifications, requests, responses and events. A page may also send `cancel { id }` for a request it no longer needs. The host still injects a frozen `window.skkuverse` before the page loads. That object carries the constants a page reads at once: the protocol version, the presentation and the capability map.

The envelope from ADR 0002 already carries requests and is tested, so a new feature is still an entry, not an envelope change. A backend call can outlast the page's need for it, such as when the user leaves the screen, so `Backend.call` takes an `AbortSignal` and the wire carries the cancellation. Constants in the injected object need no round trip, so `isSupported()` answers before the first message. The Apps in Toss web SDK 3.x uses its injected object the same way.

### D6. A capability is in one of three named states

The host injects `capabilities: Partial<Record<Capability, 'granted' | 'not_declared' | 'unsupported'>>`. A capability is `granted` when the registry's copy of the manifest declares it and the host serves it. It is `not_declared` when the manifest does not declare it, and `unsupported` when the manifest declares it but the host cannot serve it. When a capability is both undeclared and unsupported, the host reports `not_declared`, because the author fixes that in the manifest. `isSupported()` returns true only for `granted`. The map is partial because a host built before a capability existed leaves that key out. The SDK reads a missing key as `unsupported`, because that host cannot serve the capability whatever the manifest declares, so `isSupported()` returns false and D7 rejects with `unsupported`. The SDK treats that map as the only truth about what the page may do, and a page never compares versions to decide. A capability is what a manifest declares, such as `haptic` or `ads.rewarded`, and it may unlock several methods (D8).

Today `capabilities` lists method names, and a game receives the host's `GAME_PROTOCOL` in `game.init` to learn which game protocol the host speaks. A page that reasons from a version needs a table of host releases, and that table drifts from what a host grants. The host knows what it grants, so it says so directly. A boolean per capability cannot tell an undeclared capability from an unsupported one, and D7 needs that difference to choose an error code. A second map of booleans for declarations could tell them apart, but the two maps could then contradict each other, such as a capability granted but not declared. One map of three states keeps one source of truth, and no value in it contradicts another. What this shares with the Apps in Toss web SDK 3.x is the source of truth. Its host injects `is*Supported` flags, and those flags alone say whether an API is available. The `not_declared` state has no counterpart there, because Apps in Toss declares nothing at the API level.

### D7. A call the host cannot serve rejects in the page

A call whose capability is not `granted` rejects with a typed `MiniappError` before any message leaves the page. The SDK reads the capability's state from the host object (D6) and rejects with the code of the same name, `not_declared` or `unsupported`. The call never resolves `undefined`. An expected outcome is a result, not an error. When the user closes an ad early, `Ads.showRewarded()` resolves `{ granted: false, reason: "dismissed" }`.

Today an SDK function whose method the host does not grant is a no-op or a browser fallback, so a missing grant shows up as a button that does nothing. A rejection with `not_declared` or `unsupported` fails in a test or in development instead. A dismissed ad is normal use, so a page handles it with an `if`, not a `catch`. Telegram Mini Apps pairs its functions with `isAvailable()` and `ifAvailable()`, and Teams pairs each capability with `isSupported()`, so that a page checks support before it calls. `isSupported()` (D3) does that here.

### D8. One method registry defines every method

`./protocol` holds one method registry. Each entry gives a method's name, its capability, its kind (notification or request), its params guard, its timeout and its params byte cap. The host imports the registry to grant methods, the SDK reads it to gate calls, and `docs-gen` builds the protocol tables from it.

Today the facts about one method sit in four places: the `NotifyMethods` and `RequestMethods` interfaces, the `NOTIFY_METHODS` and `GAME_NOTIFY_METHODS` lists, the guards and limits in `parseMessage`, and the app's own grant lists. With one table, the host, the SDK and the docs cannot disagree about a method. A game-only method that duplicates a general one folds into it, as the Apps in Toss web SDK 3.x folded its game-only functions into generic aliases. `game.haptic` merges into `haptic.impact`, with one style union.

### D9. The manifest schema is zod 4 in its own entry, and parsing is strict

A new entry, `@skkuverse/miniapp/manifest`, defines the manifest with zod 4. The package ships the matching JSON Schema as `@skkuverse/miniapp/schema/skkuverse.schema.json`, and `packages/miniapp/test/schema.test.ts` fails when that file is stale. `./protocol`, `.`, `./game` and `./testing` stay free of dependencies. An unknown key or a bad value fails the parse.

The manifest now carries grants and a backend, so a typo must fail before the page ships, not fall back to a default. One zod schema gives the TypeScript type, the parser and the JSON Schema that an editor uses to flag a misspelled key. In its own entry, zod stays out of the page bundle and out of what the app imports from `./protocol`, and `packages/miniapp/test/entry-boundaries.test.ts` keeps it out.

### D10. A backend is one of four kinds

The manifest's `backend` is an object whose `kind` is one of these:

- `none`.
- `firebase`, with `functions`, the callables the page may name. The page calls them through the host with `Backend.call`. Before the host calls any callable, it refuses a name that the `functions` of the registry's copy (D4) does not list, and the call rejects with `not_declared`. The page never imports the Firebase SDK and holds no credential.
- `pages`. The Pages Functions backend that B1 describes, served on the miniapp's own origin.
- `http`, with `origins`, the origins of a backend of the miniapp's own, under N4.

`functions` and `origins` each hold at least one entry and no duplicates. A function name matches `^[a-z][a-zA-Z0-9]{0,39}$`. An origin is a lowercase `https` origin in the form a browser sends in `Origin`: a DNS name, an optional port and no path. `capabilities` lists `backend` exactly when `kind` is `firebase`, because the `backend` capability is the host making the call for the page.

For a `firebase` backend, the host calls the callable `mini_<id>_<fn>`. Here `<id>` is the miniapp id with every `-` replaced by `_`, and `<fn>` is the name the page passed. The mapping is injective, so no two pairs of id and function name reach the same callable. An id has no `_`, because it matches `^[a-z0-9-]+$`, and a function name has neither `_` nor `-`. So the last `_` in a callable name separates `<id>` from `<fn>`, and every `_` between `mini_` and that last `_` stands for a `-` in the id. The whole name must fit the Cloud Functions limit of 63 characters, so an id and a function name together hold at most 57. The manifest schema does not check that length yet. A later change adds the check.

`pages` and `http` are the two backends the spec allows today. `firebase` adds one that the host calls for the page, so a game or a miniapp gets a server with no token in the page. The callables live outside this repository.

### D11. One Chromium runner holds both presentations to the contract

`@skkuverse/miniapp-contract` loads both presentations in Chromium. `@skkuverse/game-contract` and its happy-dom harness go away. The game sequence rules that `checkGameContract` reports by name become numbered spec rules. N6 becomes a checked rule, because the runner now runs N1 and N2 on games.

ADR 0004 kept games on happy-dom because a game's contract was a sequence of `game.*` messages, and a real browser added nothing to it. Two facts undo that. First, happy-dom runs a page that the production CSP would stop, as ADR 0004 measured, and a game with a backend makes requests that N4 must judge. Second, two runners mean two finding formats, two exit-code schemes and two installs for one spec. ADR 0003 kept the game contract out of the CLI because of its install size. That reason still holds, because the merged runner is `miniapp-contract`, which is already a package of its own.

### D12. Identity waits for external backends

A page gets no identity of its own yet. A per-miniapp key with a one-time code, the design for a page to prove who it is to its own backend, waits until a page needs it. `Backend.call` goes through the host, which makes the call for the page, so the page needs no identity for it.

### D13. The SDK ships once, as 0.5.0

Every change that carries out this record lands on `main` unpublished. A maintainer publishes one `0.5.0` after the last of them lands. The app keeps `0.4.x` from npm until its own migration.

The states in between are not a coherent API, so none of them is published. A `0.4.x` range never resolves to `0.5.0`, so the app keeps working against the release it has. One release also means one migration for each page.

### D14. The page draws every screen, and the host draws only its bar

The page draws every screen. The host draws only its top bar with the close button. Everything else the host does is a function the page calls or an event the page subscribes to, such as ads, haptic, share, backend, the leaderboard, back, visibility and the safe area. For the leaderboard, the host opens its native ranking screen.

`presentation` stays, and it only picks the host bar. A `shell` page gets the full bar. A `game` page gets a transparent bar with only the close button. The manifest's `game` block goes away. Display identity, such as the name and the logos, lives in the registry, outside the manifest, because a second copy in the manifest would drift from the registry's. Apps in Toss moved the name and the logo out of its config into its console in SDK 3.0, and deprecated `brand` in 3.10.0. The host's start, pause and result overlays become shared UI components that the page renders. A later change deletes the wire parts that exist only to drive a host overlay: `game.phase`, the reported rect in `game.ready` and `game.layout`, and the parts of `game.over` that only fill the host's result panel. Another change removes the `game` block that `@skkuverse/miniapp/manifest` ships today.

A host-drawn overlay keeps each game's look in the app, so a new look waits for an app release. A page-drawn screen ships with the page. Apps in Toss divides the work the same way. A game there gets a navigation bar with only the more button and the close button, and it draws its own start and result screens. Its `appType` picks that bar. Its leaderboard's sort order and unit are set in its console, not in the app's config. Here, too, the sort order and the unit leave the manifest with the `game` block, and where the leaderboard is configured is decided outside this repository.

## Consequences

- **ADR 0003 loses its second package.** `@skkuverse/game-contract` goes away, and `@skkuverse/miniapp-contract` judges games too. The rest stands: the spec, its checker and its tests live here, the browser runner stays out of the CLI, and every package ships built JavaScript.
- **ADR 0004 loses "Games stay on happy-dom".** The runner judges both presentations. The rest of ADR 0004 stands.
- **ADR 0002 loses "the manifest can change presentation only".** The manifest also declares capabilities and a backend, and the host grants from the registry's copy (D4). Its envelope, host object and viewport stand, with `cancel` added (D5) and `capabilities` turned into a map (D6).
- **The SDK can throw.** The rule in `CLAUDE.md` that every SDK function is a no-op or a browser fallback, never a throw, gives way to D7 for an undeclared or unsupported call. The change that ships the domain API rewrites that rule.
- **The docs keep describing the code.** The spec, the protocol reference and the how-tos describe what the code does at each commit, as `pnpm docs:gen` and the docs checks require. Each change rewrites the parts it changes, and this record says where they are going.
- **ADR 0001's case for version skew does not cover this release.** ADR 0001 accepts skew because the protocol changes additively, so an old SDK against a new app stays safe. This record removes and reshapes messages (D1, D6, D8), so a page and an app on different sides of `0.5.0` work together only if the app still speaks the page's protocol.
- **The changes before the last carry no changeset.** The last change leaves one changeset per package for `0.5.0`, so the release notes describe the end state, not each step (D13).

These rules and parts of the protocol change:

| Today | After this record |
| --- | --- |
| [Kinds](../reference/miniapp-spec.md#kinds): the folder is the kind, and every grant follows the kind | One kind with a `presentation`, and grants per miniapp (D2, D4) |
| G1: an id is unique across `apps/` and `games/` | One folder, `apps/`, keeps ids unique (D2) |
| G3: a game has no backend | Retired. A game declares a backend like any other page (D10) |
| B1: `"backend": "functions"` in `deploy.config.json` | `backend` kind `pages` in the manifest (D10) |
| N4: a backend named by a `VITE_*` value, for miniapps only | `backend` kind `http`, for both presentations (D10, D11) |
| N6: the operator reviews N1 and N2 for a game | Checked by the runner (D11) |
| M1: the manifest holds one key, `shell`, and the parser drops a bad field | A strict manifest for every package (D9) |
| Protocol rule 3: grants follow the origin and its kind | Grants follow the miniapp's declared capabilities (D4, D6) |
| `capabilities` in the host object lists method names | A map from each capability to `granted`, `not_declared` or `unsupported` (D6) |
| `RequestMethods`, `NOTIFY_METHODS` and `GAME_NOTIFY_METHODS` | One method registry (D8) |
| `game.haptic` | Merged into `haptic.impact` (D8) |
| `game.revive`, and `revives` and `revivesLeft` in `GameOver` | `Ads.showRewarded()`, and the reward ids redeemed in a run (D1) |
| `GAME_PROTOCOL` in `game.init` | One protocol version, and no version tables (D6) |
| `@skkuverse/game-contract` and the rules `checkGameContract` names | One runner, and numbered spec rules (D11) |
| The host draws a game's start, pause and result overlays | The page draws them with shared UI components, and the host draws only its bar (D14) |
| `game.phase`, the reported rect, and the result-panel parts of `game.over` | Deleted (D14) |
| The manifest's `game` block | Removed. Display identity stays in the registry, outside the manifest (D14) |

Some of the design stays unproven:

- How a manifest reaches the registry is not chosen yet. Until it is, nothing shows that the `capabilities` and the `backend` in the registry's copy come from a source a page deploy cannot change (D4).
- The app host is not built against the method registry yet, so the grant model is proven only against the fake host in `./testing`.
- `Ads.showRewarded()` is proven only against scripted results. The real ad flow belongs to the app, and confirming a reward happens outside this repository.
- The order in which the app and the pages move to `0.5.0` is not decided. The app's own migration decides it, and with it how a live `0.4.x` page behaves in a migrated app and how a `0.5.0` page behaves in an app that still runs `0.4.x` (D13).
- `check` will compare the domains a page's source uses against its declared capabilities. A static scan misses a dynamic access, so the host's refusal at run time stays the boundary.

## Alternatives considered

**Keep two kinds.** Rejected. Backends and rewarded ads now apply to both kinds, so each would be designed twice. D4 and D6 meet the split's purpose, that a game never holds a miniapp's grant, more narrowly. A page holds only what its own manifest declares.

**A kind flag on a shared origin map.** Rejected. skkuverse-app's ADR 0021 rejected it because every consumer of the map would have to learn to exclude games, and one miss would hand a game every miniapp grant. Per-miniapp grants change what a miss does. The host grants a capability only when the miniapp's declared list names it, so a consumer that misses a capability removes a grant instead of adding one. No grant set exists per kind, so none can leak.

**Penpal or Comlink as the transport.** Rejected. Both are RPC libraries for `postMessage` between windows, workers or ports. This channel is `ReactNativeWebView.postMessage` one way and `injectJavaScript` the other, so either library needs an adapter here. Both let one side call any function the other side exposes, while the host must check each message against a declared method, its guard and its byte cap (D8). `./protocol` also imports no package, so the app imports it with nothing else.

**Version tables in the page.** Rejected. A page that maps a host version to its features needs the host's release history, and that table drifts from what a host grants. Today `game.init` carries such a version, `GAME_PROTOCOL`. The host knows what it grants, and D6 has it say so.

**Keep host-drawn game overlays.** Rejected. Every new game look would need an app release, and a game should ship without an app release or an OTA update. The host drew no screen that carries a security property. Score trust comes from validation on the server, not from who draws the result panel.

**A tolerant manifest.** Rejected. Today a bad field falls back to its default, so a broken manifest still opens. That was safe while the manifest held presentation only. With capabilities and a backend in it, a dropped field changes what a page may do or where it may call, and nothing says so. `ship` refuses a package that fails `check`, so under a strict parse a broken manifest never deploys.

## Amendment 2026-11-29: what the code shipped changes in D1, D3, D5 and D10

The code that carries out this record differs from it in four places. The decisions above stay as written, and each paragraph says what holds now.

### D1. A reward is a `rewardId`, not a field of `GameOver`

D1 says `GameOver` reports the reward ids the page redeemed during the run. That no longer holds. D14 deleted `game.over` along with the rest of the host-overlay protocol, so there is no `GameOver` and no field on it. The reward is the `rewardId` in the outcome of `Ads.showRewarded()`, `{ granted: true, rewardId }`. The page passes that id to a callable of its own through `Backend.call`, and the backend accepts it only after it checks it against the app's record of the grant. The app writes that record before it answers `granted: true`, and a `rewardId` is single-use and bound to the user, the miniapp id and the placement. The record and the check live outside this repository. The rest of D1 stands: the page draws the offer, the host runs the ad and decides the grant, and the host event `game.revive` is gone.

### D3. `isSupported()` means callable now

D3 says each domain has `isSupported()`, and D5 says it answers before the first message. It answers a narrower question now. A domain's `isSupported()` is true when a call of its method would pass the SDK's gate at this moment, which takes two things: `App.ready()` has resolved, and the host reports the capability `granted` (D6). Before `App.ready()` resolves it is false, so a button drawn on it is a button whose call works, and a call before the handshake throws `not_ready`. Two functions answer earlier, because they need no handshake: `App.isSupported()` is true once the host object exists, and `Viewport.isSupported()` is true inside the app. A page that draws a control from `isSupported()` redraws it when the page becomes ready. `bootGame` calls its `onReady` for that, and the React hooks follow it.

### D5. A request carries an `ack`

D5 keeps the envelope's four kinds and adds `cancel`. A sixth message, `ack`, joined it with the request ack. The app answers a request it accepts with `{ ack: { id } }` before its response. Accepted means the message parsed, the page is granted the method and the params passed the guard. An app that refuses a request answers with an error response and no ack. The page waits in two stages. The ack must arrive within `ACK_TIMEOUT_MS`, 2000 ms, counted from the send. A request with no ack in that window rejects with `internal`, and the SDK posts `cancel { id }`, so the app drops a request it has not started. After the ack the method's own `timeoutMs` runs, counted from the ack, and a request that outlasts it rejects with `timeout` and posts `cancel` too. A response settles the request at either stage. A method whose `timeoutMs` is null, such as `ads.showRewarded`, keeps the ack window and then waits for its response or for the page's `signal`. Without the ack, a dropped `backend.call` would look like a hang for its whole 75 s timeout. The window is short because the bridge is local. `cancel` abandons the page's wait and never rolls back work the app already started.

## Related

- [miniapp-spec](../reference/miniapp-spec.md): the rules this record changes
- [protocol](../reference/protocol.md): the envelope, the host object and the game methods
- [0002-miniapp-protocol-shell-viewport](0002-miniapp-protocol-shell-viewport.md): the envelope and the manifest this record builds on
- [0003-spec-checker-in-this-repository](0003-spec-checker-in-this-repository.md): the checker and the game contract as two packages, superseded in part
- [0004-run-miniapp-contracts-in-a-browser](0004-run-miniapp-contracts-in-a-browser.md): the browser runner, superseded in part
- `skkuverse-app/docs/decisions/0021-host-games-and-check-their-scores-on-the-server.md`: trust per kind, and the rejected kind flag

### D10. The manifest parser checks the callable length

D10 says the manifest schema does not check the callable name's length yet, and that a later change adds the check. The check exists. `parseManifest` rejects a `firebase` backend when `callableName(id, fn)` is longer than 63 characters, the Cloud Functions limit, and the issue names the callable, its path in `backend.functions` and its length. The JSON Schema cannot express the sum of an id and a function name, so only `parseManifest` carries the check, and `miniapp-cli check` reports it as M1. The rest of D10 stands.
