---
title: Miniapp Spec
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-12-26
audience: public
---

# Miniapp spec (v3)

> What a miniapp or a game has to be before skkuverse hosts it: its identity, its package, its build output, its page, its manifest, the capabilities and backend that manifest declares, and what its code may not do. For anyone building one, first-party or a club's.

## Summary

skkuverse hosts every miniapp and every game itself. Each hands over a package, and the operator ships its static build to Cloudflare Pages: a `shell` page at `https://<id>.mini.skkuverse.com`, a `game` page at `https://<id>.game.skkuverse.com`. The package's manifest says which it is. The only path to either host is `ship`, which builds the package, checks it against this spec, writes the platform's own files into the build, and deploys. A package that fails the check does not deploy.

Each rule has an ID, a kind and the packages it applies to. The kind says who enforces it:

- **checked**: a tool enforces it, and each failure prints the rule ID and the heading of this document that defines it (`--json` adds it as `spec`). `check` reads a package's files, in `packages/cli/src/check.ts`. `miniapp-contract` loads the built miniapp in Chromium and watches what the page does, in `packages/miniapp-contract/src/`, and it enforces N1 to N4, N6, P1 and P2. What each tool cannot see is in its own README, and a checked rule is held only as far as its tool observes it.
- **review**: the operator reads the code for it before a first release and when a release touches it.

The **For** column says which packages a rule applies to: `shell` for a package whose manifest says `presentation: "shell"`, `game` for one that says `"game"`, `both` for either. A rule for one is never checked against the other.

<!-- docs-gen:begin spec-rule-count -->The spec holds 41 rules: 31 are checked and 10 are for review.<!-- docs-gen:end spec-rule-count -->

Numeric limits are not repeated here. Each rule names the file that owns its value.

## Presentations

There is one kind of package. Its manifest names a `presentation`, `shell` or `game`, and the presentation picks the bar the app draws over the page, the host the build is served at, and the rules whose For column names it. It grants nothing: the host grants a page the capabilities its manifest declares and nothing else. Every package lives under `apps/<id>/`, so a folder name keeps an id unique. The Pages project is `miniapp-<id>` for a shell page and `game-<id>` for a game.

## What the app serves

The app draws one thing, its bar with the close button, and serves the methods in the registry (`METHODS` in `packages/miniapp/src/protocol/methods.ts`). The page draws every screen, a game's start, pause and result screens included. A page and the app trade notifications, requests, cancellations, acks, responses and events, in the envelope that [protocol.md](protocol.md#messages) defines.

- **Capabilities have three states.** The app reports each capability as `granted`, `not_declared` or `unsupported`. `not_declared` wins when both apply, because a page that asked for nothing is not told what the app lacks. A domain's `isSupported()` is true only for `granted`, and only once `App.ready()` has resolved. Two functions need no handshake: `App.isSupported()` is true once the host object exists, and `Viewport.isSupported()` is true inside the app.
- **The SDK refuses first.** A call the app would not grant throws a `MiniappError` before any message leaves the page, outside the app too. An expected outcome, such as a declined ad, is a result and never an error.
- **A request is acked, then answered once.** The app acks a request it accepts within `ACK_TIMEOUT_MS`, and a request with no ack rejects with `internal`. A page may cancel a request, which abandons the wait and never rolls back work the app already started.
- **Error codes** are <!-- docs-gen:begin error-codes -->`unsupported`, `not_declared`, `not_ready`, `invalid_params`, `timeout`, `cancelled`, `busy`, `rate_limited`, `backend` and `internal`<!-- docs-gen:end error-codes -->.

[protocol.md](protocol.md) holds the method tables, the clocks and the events.

## Identity

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| R1 | checked | both | The id matches `ID_PATTERN` in `@skkuverse/miniapp/manifest`, the same pattern the server registry enforces. The package directory is named after the id. An id never changes once registered |
| R2 | checked | shell | `src/main.tsx` renders `<MiniappRoot id="<id>">` with the id as a string literal |
| R3 | checked | shell | `<MiniappRoot>` says `browser="block"` or `browser="allow"` explicitly |
| R4 | checked | both | The operator's `deploy.config.json` has an entry for the id, and its Pages project starts with `miniapp-` for a shell page and `game-` for a game. The host is `<id>.mini.skkuverse.com` for a shell page and `<id>.game.skkuverse.com` for a game. Any other host is an exception, listed below with its reason |

## Package

A package is one directory, `apps/<id>/`:

```text
apps/<id>/
  package.json          scripts: dev, build, typecheck (test optional)
  index.html
  vite.config.ts        base: '/'
  tsconfig.json
  public/skkuverse.json the manifest
  src/main.tsx          a shell page renders <MiniappRoot>; a game's entry is src/main.ts
  README.md             what it is, where its data comes from, how it deploys
```

`miniapp-cli new <id> --presentation shell|game [--backend firebase]` creates one from `packages/cli/templates/<presentation>/`, which is also where its file tree is defined. Every template has tests and a page that calls `App.ready()`, and passes `check` once it is installed and built.

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| S1 | checked | both | Every file in the tree above exists (`REQUIRED_FILES`), with the entry of its presentation (`ENTRY_FILE`), and `package.json` is a JSON object |
| S2 | checked | shell | The stack is Vite, React and TypeScript: the package depends on `REQUIRED_DEPENDENCIES`. The templates take versions from the workspace catalog (`pnpm-workspace.yaml`) of the repository they are scaffolded into, rather than per package |
| S3 | checked | both | `package.json` defines `REQUIRED_SCRIPTS` |
| S4 | checked | both | The **installed** `@skkuverse/miniapp` is at least `SDK_FLOOR`. The check reads the installed copy rather than the declared range, because a `0.x` caret never crosses a minor and `^0.2.1` silently stays below `0.3.0` |

## Build output

`build` writes a static site to `dist/`. Server-side rendering is not accepted.

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| O1 | checked | both | `dist/` holds `index.html` and `skkuverse.json` |
| O2 | checked | both | `dist/` holds none of `PLATFORM_FILES` (`_headers`, `_redirects`, `_routes.json`, `_worker.js`, `functions/`) and no `404.html` at any depth. The platform writes the first two. The others would run server code or replace the single-page fallback |
| O3 | checked | both | Every file under `dist/assets/` carries a content hash in its name. The platform serves that folder as immutable |
| O4 | checked | both | File count and file size stay within the [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) (`MAX_FILES`, `MAX_FILE_BYTES`) |

## Page

`miniapp-contract` loads a package under the presentation its manifest names. It holds a game to N6 where it holds a shell page to N1 and N2, and it does not hold a game to N3, because a game has no `<MiniappRoot>`.

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| H1 | checked | both | `index.html` has `<html lang>` and a viewport `<meta>` with `viewport-fit=cover`. Every executable `<script>` has a same-origin, root-absolute `src`. No inline script and no `on*=` handler attribute, since the platform's CSP blocks both |
| N1 | checked | shell | Inside the app, a page leaves its own origin only through the SDK's `link.open` (`Link.open()`, `Link.handleClick()`). `miniapp-contract` clicks every link and button in DOM order on each same-origin route it reaches, and fails when the page, or a popup it opens, navigates to another origin with no `link.open` post for that URL. It does not click a `<div onClick>`, and it misses a navigation a timer fires after the click settles |
| N2 | checked | shell | A debug switch, such as a clock override read from the query string, works only under `import.meta.env.DEV`. `miniapp-contract` finds each query key a built script reads through a literal `.get`, `.getAll` or `.has` call and loads `/` with it set to `1` and to `true`. It fails when a load shows other text, posts other messages or requests other addresses than the plain load. A key read any other way, such as a loop over `URLSearchParams`, is not found, and neither is a switch read only in a lazily loaded route, because the runner loads `/` alone, and a key the miniapp uses on purpose is listed in its `queryParams` in `deploy.config.json` |
| N3 | checked | shell | Every user-facing route renders inside `<MiniappRoot>`. `miniapp-contract` loads every route its crawl found with no host, and fails when `<MiniappRoot>` has not marked `<html>` with `data-sv-chrome`. A route it cannot reach by a link or a click, and a hash route, is not judged. The operator pages listed in `operatorPaths` in `deploy.config.json` are skipped and named in a warning, and N5 covers them |
| N5 | review | shell | An operator page, such as `/admin`, may sit outside `<MiniappRoot>` and must require a token. It is listed in `operatorPaths`, and the operator reads that it asks for the token |
| N6 | checked | game | A game leaves its origin only through `link.open` and keeps each debug switch behind `import.meta.env.DEV`, as N1 and N2 ask of a shell page. `miniapp-contract` loads a game as it loads a shell page, clicks every link and button, loads `/` with each query key a built script reads, and fails on the same findings as N1 and N2, reported as N6, with the same misses. It never taps a canvas, so a navigation only a tap on the canvas starts is not seen. It does not hash a canvas either: N2's comparison holds the page's text, its posted messages and its requests, so a debug switch such as `?god=1` that changes only what a canvas draws is not seen |
| P1 | checked | both | Every message the page posts to the app is one the app accepts: a notification or request of a method in the registry whose params that method's guard keeps, or a cancellation. The app drops the rest without a word. `miniapp-contract` records every message the page posts in each load with the host present, and fails on one that does not parse. For a game it also delivers, after the first load and through the host's own `receive`, what the app sends a running game: `app.visibility` hidden, then visible, then `app.back`, so a message a pause, resume or back handler posts is seen. The SDK builds only messages that parse, so a page breaks it by posting to `window.ReactNativeWebView` itself, which G2 also forbids in the source. A message the page posts only after the runner stops watching is not seen, and neither is one on a path only long play reaches, because the runner fakes no clock and plays no game |
| P2 | checked | game | The page sends `app.ready` once it has loaded with the host present, which `bootGame` does, because the app holds every event it has for a page until it hears it. `miniapp-contract` loads `/` with the host installed before the page and fails when the page has posted no `app.ready` once that first load settles, before the runner delivers an event or clicks, so a game that sends it only from a click handler fails. It does not install the host late, so how the page waits for a host that is slow is not judged, and it does not hold a shell page to this |
| G2 | checked | game | The page boots through `bootGame` from `@skkuverse/miniapp/game`, which installs the page guard and sends `app.ready`. Its source never posts to `window.ReactNativeWebView` itself and never reads, defines or replaces the host global (`window.skkuverse`) |
| G6 | review | game | The game silences its audio when the page is hidden and plays it again when the page is visible, whether or not the run resumes. A page hides when the app goes to the background and while a screen the app opened covers it, such as an ad or the ranking. `bootGame` turns `app.visibility` into `onSilence(true)` and `onSilence(false)`, and the game wires its sound bank to it. The runner delivers the hiding (P1) and cannot hear a game, so the operator reviews that the sound stops |

## Manifest

`public/skkuverse.json` declares what the package is: its `id`, its `presentation`, the `capabilities` the host may grant it, its `backend`, and a `shell` block for a shell page. The fields are in the JSON Schema that `@skkuverse/miniapp` publishes (`schema/skkuverse.schema.json`, which the file's `$schema` points an editor at) and, for the shell block, in [protocol.md](protocol.md#shell). The manifest holds no name or logo: the registry holds those.

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| M1 | checked | both | The file parses against the manifest schema, which `parseManifest` in `@skkuverse/miniapp/manifest` enforces. Every key is known and every value valid, a shell page has its `shell` block and a game has none, `capabilities` lists `backend` exactly when `backend.kind` is `firebase`, and every callable name fits the Cloud Functions limit. Its `id` is the package id, and it stays within the registry's fetch cap (`MAX_MANIFEST_BYTES`). `dist/skkuverse.json` is the same file, so the manifest that deploys is the one the author wrote. Each problem is reported with its path in the manifest |

`parseManifest` is strict: a misspelled key is an error, never a missing one. A manifest that does not parse leaves the presentation unknown, so the rules that follow from it wait until it does.

## Capabilities

The host grants a page the capabilities its own manifest declares, and nothing else. The author declares each one next to the code that uses it, and `check` reads both.

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| C1 | checked | both | Each SDK domain the page's source calls has its capability in `capabilities`. `check` reads every script under `src/` that is not a declaration or a test. It takes a domain the script imports from `@skkuverse/miniapp` by value, and names anywhere but in a type, a property name or a declaration. A domain is the namespace of a wire method in `METHODS` (`packages/miniapp/src/protocol/methods.ts`), so `Share.open()` is `share.open`, and its capability is the one the registry grants that method under: a method added there is found with no change in the checker. `CampusMap` is the one name the registry cannot give, because the SDK avoids shadowing the built-in `Map`. A method the registry grants to every page, such as `App.ready()`, needs none. The scan follows an alias (`Share as S`), `import * as Sdk` (`Sdk.Share`, `Sdk["Share"]`) and a named re-export. It does not see an `export *`, a destructured namespace, a computed member, or a component from `@skkuverse/miniapp/react/ui` that calls a domain for the page, and a local name that shadows an imported domain counts as a use. The host's refusal at run time is the boundary |
| C2 | checked | both | A declared capability is one some source uses. A capability that no domain in the source needs is a warning, never an error, because the host then grants more than the page uses. The scan of C1 has the same limits, so a capability reached only through what it cannot see is warned about by mistake |

## Backend

A package declares where its server side lives in `backend.kind`: `none`, `firebase`, `pages` or `http`. skkuverse hosts the static page, not the club's server.

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| N4 | checked | both | The backend URL is absolute and comes from a `VITE_*` variable in a committed `.env.production`, which holds public values only. The backend allows the miniapp's origin through CORS. Authentication uses a token, not a cookie, because the iOS web view blocks third-party cookies. `miniapp-contract` records each `fetch`, XHR, EventSource and WebSocket to another origin in every load it makes, and fails on an origin that no `VITE_*` value names, on a request that asks to send cookies, and on a backend whose answer to the CORS preflight a browser on the miniapp's origin sends (or to a simple `GET` or `HEAD` itself) does not allow the request. A connection the production CSP refuses, which a game's headers do for any origin its manifest's `backend` does not declare, is a finding too, and a resource another directive refuses, such as an image from another origin, is a warning. It sends no `POST`, `PUT`, `PATCH` or `DELETE`, and warns about a simple `POST` instead. It does not read the code, so that the URL comes from a `VITE_*` variable, that `.env.production` is committed and that it holds public values only are the operator's to review: the runner takes the origins from that file when it exists. It judges a `fetch` or XHR a Worker makes, but its cookie check runs only in the top window, so it misses a Worker's request that asks for cookies, and it refuses and warns about a WebSocket a Worker opens without judging it. It does not judge a beacon or an image, and it reaches a backend over the network |
| B1 | checked | both | **First-party only.** A package whose manifest says `backend.kind` is `pages` keeps a Pages Functions backend in `functions/` with its `wrangler.toml`, served on its own origin under `/api/*` and deployed in the same `ship`. A `functions/` directory under any other `backend.kind` fails the check |
| B2 | checked | both | With `backend.kind` `firebase`, no script under `src/` imports `firebase`, `firebase/*` or `@firebase/*`. The host calls the callables that `backend.functions` lists for the page, through `Backend.call`, so the page holds no Firebase credential. `check` reads an `import`, an `export … from`, an `import()` and a `require` with a literal specifier, types included, and does not see a specifier the code computes |

## Storage

The app serves no storage method. A page that keeps something between runs uses the browser's `localStorage`.

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| L1 | review | both | `localStorage` holds non-sensitive display state only, such as a best score, a sound switch or a UI preference. It is local to one device, is never synced and may vanish, so the page never depends on it being there. The score that counts stays on the server, which the page reaches with `Backend.call`. A draft that belongs to a person, such as a note or a form in progress, goes through `Backend.call` too, because a device that loses its storage would lose it. No tool reads what a page writes, so the operator reviews it |

## Layout

The app's bar sits over the page. A shell page's bar is full width. A game's bar is transparent and holds the close button, so it covers part of the page without hiding it.

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| V1 | review | both | The page keeps interactive UI out of the area under the app's bar, the close button's area included. It pads by the viewport: `--sv-inset-*` in CSS, or `Viewport.get()` and `Viewport.subscribe()` where a layout runs in script, as a canvas does. Those insets sum the device's own (`safeArea`) and the bar's (`contentSafeArea`). The screens in `@skkuverse/miniapp/game/ui` already pad by them. What the app puts in `contentSafeArea` for a game's bar is the app's to report, and this repository's fake host reports zero, so the run in a browser does not show the zone: the operator checks a layout under a fake host given `IPHONE_VIEWPORT` (`@skkuverse/miniapp/testing`), or in the app. `IPHONE_VIEWPORT` measures the shell's 44 px header, so for a game it approximates the zone and does not match it. No tool judges where a control sits |

## Ads

A page may offer a rewarded ad. The page draws the offer and the app runs the ad and decides the grant ([protocol](protocol.md#rewarded-ads)), so these rules are about where a page puts the offer and what it does with the answer. They follow the placement rules of the ad networks behind the app's ads, as Apps in Toss states them. No tool reads where a page puts an offer, so the operator reviews each one before a first release and when a release touches the page's ads.

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| A1 | review | both | No offer on a screen that is only passing through: an intro, a loading screen, a cutscene or a popup. The offer sits on a screen the player reached on purpose and can wait on, such as the result screen after a run |
| A2 | review | both | No offer beside a control or over the play area. The offer is a screen of its own, `createRewardedOfferScreen` from `@skkuverse/miniapp/game/ui` or the same shape, and never a button next to the controls, where a tap meant for the page could start an ad |
| A3 | review | both | A click earns nothing, and an ad never starts by itself. The offer says what the player gets before they press anything, and an ad starts only from a press on its watch button. The page never asks the player to click the ad, and never rewards a click |
| A4 | review | both | The offer never blocks leaving. It has a decline button that is always on, and a page that handles `app.back` treats it as a decline while an offer is up |
| A5 | review | both | A page holds no ad unit id: it names a placement, and the app maps it to the unit it holds. Tests and development builds run against `createFakeHost`, whose ads are scripted, so no test shows a live ad |
| A6 | review | both | Show a reward only on `granted: true`, never for a decline, a rejection or a call still in flight. The page's own `granted` is display state and never proof, because a script in the page can forge the SDK's outcome. A reward matters when it has value, such as points or a prize. A reward that costs nothing if faked, such as continuing a game run, needs no backend: the page gives it on `granted: true`. A reward that matters is confirmed by a backend that accepts a `rewardId` only after it checks the app's record of the grant: the app records every grant outside the page before it answers `granted: true`, and a `rewardId` is single-use and bound to the user, the miniapp id and the placement, so an id the page made up, replayed or took from another miniapp gains nothing. For such a reward, the page passes the outcome's `rewardId` to a backend its manifest declares (`Backend.call`). The record and the check live outside this repository ([protocol](protocol.md#what-makes-a-rewardid-count)) |

## What the platform writes

`ship` copies `dist/` to a staging folder and adds two files, defined in `packages/cli/src/platform.ts` and derived from the manifest's `presentation` and `backend`:

- `_headers`: a Content Security Policy restricting scripts to the page's own origin, and an immutable cache rule for `/assets/*`.
- `_redirects`: the single-page fallback to `index.html`.

The CSP restricts scripts only. Styles stay open because miniapps load the Tossface stylesheet from a CDN and `@skkuverse/ui` injects an inline `<style>`. The risk worth closing is code that changes after review, and that means scripts.

A game gets the game headers instead, from the same file, and the origins its manifest's `backend` names:

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| G4 | checked | game | A game is served only with the game headers `ship` writes: scripts and media from the game's own origin alone, connections to its own origin and to the `backend.origins` of an `http` backend, images and media also as inline data, no frames at all (`frame-src 'none'`), and an immutable cache rule for `/assets/*`. The game ships no headers of its own (O2) |
| G5 | checked | game | The built `dist/` loads only what the game headers allow. Its HTML has no inline `<style>`, no `style=` attribute and no `<iframe>`, `<object>` or `<embed>`. Every `<link>`, `<img>`, `<audio>`, `<video>` and `<source>` URL is on the game's own origin, or inline data where the headers allow it: images, media and an icon `<link>`. Its CSS loads fonts only as files on its own origin, never as inline data, and imports and images from its own origin, with images also as inline data. A page that decodes sound through `fetch` inlines no `data:audio`, because `connect-src 'self'` blocks fetching a `data:` URI. Scripts are H1's |

A game's CSP is defence in depth, not the boundary against whoever can deploy its Pages project. The boundary is what the app grants a game origin, plus the server's check of every ranked result. Its game host also passes the game's origin to `hostBootstrapScript`, so the host object is defined only in the top window of that origin, never in a subframe or a document the web view reached by navigating ([protocol](protocol.md#the-host-object)).

## Bundle trust

What a page's code may not do. The three rules read the page's source and the scripts it built with the TypeScript parser. T1 flags any direct `eval` call whatever its argument. The rest read literals only: code that computes what it loads or opens is not seen. The page CSP blocks evaluated strings and scripts from other origins, because neither policy has `'unsafe-eval'` and `script-src` is `'self'`. An import with a computed specifier to a same-origin file is neither read by T2 nor blocked by the CSP. Computed navigation, such as `location.href = url`, is not stopped by CSP and is left to N1 checks or N6 review. They follow the Apps in Toss game review checklist.

| Rule | Kind | For | Requirement |
| --- | --- | --- | --- |
| T1 | checked | both | No `eval`, no `new Function` and no `Function()` call, and no `setTimeout` or `setInterval` given a string, in the source or in any built script. The page CSP has no `'unsafe-eval'`, so such code throws in the app. `Function("return this")`, the global-object lookup that bundled libraries keep, is not one. A dependency's own use counts, so a library that evaluates a string fails the package. Code assembled another way, such as `(function () {}).constructor(code)`, is not seen |
| T2 | checked | both | No code from another origin. An `import`, an `export … from`, an `import()`, a `require()` (or `import x = require()`) or an `importScripts()` whose specifier is a literal `http:`, `https:`, `data:` or `blob:` URL, or one that starts with `//`, fails, in the source and in any built script. A bundler's own scheme, such as `virtual:`, is not one. H1 already fails a `<script src>` that is not same-origin. A computed specifier, and a script element made at run time, are not read |
| T3 | checked | both | A page leaves its origin only through `Link.open`. An assignment to `location` or `location.href`, a call of `location.assign`, `location.replace` or `window.open`, and an `<iframe>` (in a built HTML file, in JSX, or as `jsx("iframe", …)`) fail when the target is a literal URL off the page's origin, which `about:blank` is not. A target the code computes is not read, and neither is a link the player taps: N1 judges what a shell page does at run time |

## Exceptions

| Miniapp | Rule | Exception | Reason |
| --- | --- | --- | --- |
| `eskara-2026` | R4 | Host `eskara.miniapp.skkuverse.com` | It predates the `*.mini.skkuverse.com` rule, and released builds, map data and festival links name it. Moving it gains nothing the miniapp uses |

## Changing the spec

A new rule lands here and in the tool that enforces it, together, and the existing miniapps are brought into line in the same change. A rule `miniapp-cli check` raises goes in `RULE_SECTIONS` in `check.ts`. A rule the `miniapp-contract` browser runner raises goes in `CONTRACT_RULES` in `packages/miniapp-contract/src/rules.ts`. A rule only a reviewer can judge is marked review rather than left out.

`packages/cli/test/spec-coverage.test.ts` fails when this document and the checker disagree. Every checked rule has to be raised by one of the two tools, asserted by a test, and listed in `RULE_SECTIONS` or `CONTRACT_RULES` (never both) under the heading its table sits in. A rule `miniapp-contract` enforces is `shell` here. A rule marked review is in neither tool, and a rule in either is marked checked here. Renaming a heading that holds a rule means updating whichever record holds it, because `check --json` and the runner's findings link to the heading.

## Related

- [protocol.md](protocol.md): the messages, the host object, the shell manifest and the viewport
- [lay-out-for-safe-areas.md](../how-to/lay-out-for-safe-areas.md): padding with `--sv-inset-*`
