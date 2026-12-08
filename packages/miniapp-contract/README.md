# @skkuverse/miniapp-contract

[![npm](https://img.shields.io/npm/v/@skkuverse/miniapp-contract?logo=npm)](https://www.npmjs.com/package/@skkuverse/miniapp-contract) [![Apache-2.0 License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/spencer0124/skkuverse-miniapp/blob/main/LICENSE)

Opens a built skkuverse package, a shell page or a game, in Chromium, with the headers `ship`
deploys and the app's host installed, and fails when the page breaks one of the runtime rules
(N1 to N4, N6, P1 and P2) of the
[miniapp spec](https://github.com/spencer0124/skkuverse-miniapp/blob/main/docs/reference/miniapp-spec.md).
`miniapp-cli check` reads files. These rules are about what the page does, so this
runner loads the page and watches it.

## Features

- **Serves the page with its production headers.** Serves `dist/` with the CSP and headers `ship` deploys and installs the app's host script. The host answers every request with `null` and requests to other origins are stopped, so a page that depends on a real answer can behave differently than in the app.
- **Clicks through the page.** Clicks the visible, enabled links and buttons on every route it reaches, up to a limit per route, and fails a navigation off the origin that does not go through `Link.open` (N1, N6). [What it does not see](#what-it-does-not-see) lists the limits.
- **Finds debug switches.** Loads the page with each query key its scripts read and fails one that changes what the page shows, posts or requests (N2).
- **Holds network access to the declared backends.** Records every request to another origin and fails one to an origin the package's `.env.production` does not name or one that sends cookies. It fails a request the backend's CORS answer does not allow, except a simple `POST`, which it reports as a `warn` line (N4).
- **Checks every message the page sends to the app.** Fails a method the app does not accept or params its guard refuses (P1), and a game that never sends `app.ready` (P2).
- **Nothing leaves the machine but its own CORS checks.** Requests to other origins are stopped, and no backend receives a `POST`, `PUT`, `PATCH` or `DELETE`.
- **Clear exit codes.** `0` passes, `1` names each broken rule, `2` says why it could not judge, and `--json` prints the findings as `miniapp-cli check --json` does.

## Install

It needs <!-- docs-gen:begin engines package=miniapp-contract -->Node 22.13 or later<!-- docs-gen:end engines -->.

```sh
pnpm add -Dw @skkuverse/miniapp-contract
pnpm exec miniapp-contract install      # once: the headless Chromium the runner drives
pnpm exec miniapp-contract              # every built package under apps/
pnpm exec miniapp-contract <id>...      # the packages named
pnpm exec miniapp-contract --dir <path> [--id <id>]   # one built folder, no repository needed
```

Build each package first. The runner judges `dist/`, the folder `ship` deploys. In a
repository it reads `deploy.config.json` from the folder that holds it, which it finds by
walking up from the working directory or takes from `--root <path>`.

The package's manifest says which rules apply. The runner reads `public/skkuverse.json`, as `ship`
and `check` do, and parses it as `./manifest` does. The copy the build puts in `dist/` is not read. Its `presentation` picks the headers the page is served with, the
presentation the host announces, and the rules below. A package with no manifest, or one that
does not parse, exits 2: the runner cannot tell which rules apply.

## What it checks

Each run serves `dist/` on 127.0.0.1 with the `_headers` and `_redirects` that `ship`
writes for the package's presentation and backend, so the page runs under the production CSP,
the game's own for a game. The page reaches no other origin. A
navigation to another origin gets an empty 204 answer, so the page stays where it is. Any
other request to another origin is aborted, and every WebSocket is closed before it
connects. Each page the runner opens gets its own proxy, a server inside the runner that
refuses every connection, and only the served origin bypasses it, so a connection the
routing cannot see, such as a WebSocket a Worker opens, is refused too. Chromium sends
WebRTC's UDP only through a proxy, and this one carries none, so a STUN or TURN server
receives no packet.

The only requests that leave the runner are its own N4 checks, sent from Node. For each
backend that `.env.production` names and the page called, it sends the CORS preflight a
browser would send, or, for a simple `GET` or `HEAD`, that request itself, to the exact
production URL the page asked for. It sends one for each URL, method and header set, so a
`GET` with side effects runs once in every run, in CI too. No backend receives a
`POST`, `PUT`, `PATCH` or `DELETE`.

| Rule | For | What the runner does | It fails when |
| --- | --- | --- | --- |
| N1 | shell | Loads `/` with the host, clicks every link and button in DOM order, and repeats that on every same-origin route it reaches. | The page, or a popup it opens, navigates to another origin with no `link.open` post for that URL. |
| N2 | shell | Finds each query key a built script names in `.get("<key>")`, `.getAll("<key>")` or `.has("<key>")`, in a script that reads `URLSearchParams`, `searchParams` or `location.search`. Loads `/` with each key set to `1` and to `true`. | A load with a key shows other text, posts other messages or requests other addresses than the plain load. |
| N3 | shell | Loads every route the crawl found with no host, as a browser does. `<MiniappRoot>` marks `<html>` with `data-sv-chrome` outside the app. | A route leaves `data-sv-chrome` unset, so it renders outside `<MiniappRoot>`. |
| N4 | both | Records each fetch, XHR, EventSource and WebSocket to another origin, and what the page asked of it, in every load the runner makes, N2's and N3's included. Asks each named backend what a browser on the package's production origin (`https://<id>.mini.skkuverse.com` for a shell page, `https://<id>.game.skkuverse.com` for a game) asks it: the CORS preflight for a request that needs one, and the request itself for a simple `GET` or `HEAD`. | The origin is not the origin of a `VITE_*` value in the package's `.env.production`, the page asks to send cookies (`credentials: 'include'`, `withCredentials` or a `Cookie` header), or the backend's answer does not allow the request. |
| N6 | game | The checks of N1 and N2, on a game: clicks every link and button on `/`, and loads `/` with each query key a built script reads. It never taps a canvas. | The finding N1 or N2 would name, reported as N6. |
| P1 | both | Records each message the page posts to the host in every load that has the host. For a game, it also delivers `app.visibility` hidden, then visible, then `app.back` after the first load, through the host's `receive`, settling after each. | A message the app does not accept: text that is not a message, a method the registry does not list, or params its guard refuses. |
| P2 | game | Loads `/` with the host installed before the page, and records what the page has posted when that first load settles. | The page has posted no `app.ready` by then. One sent only after a click does not count. |

A request needs a preflight when its method is not `GET`, `HEAD` or `POST`, or when it
sets a header CORS does not allow by default, as the Fetch standard says. A simple `POST`
needs none, and a browser judges CORS on the answer to the write itself, so the runner
does not send it. It prints a `warn` line for that backend instead.

The clock is pinned and `Math.random` is seeded in every load, so two loads of one URL
render the same. The host is the app's real `hostBootstrapScript`, presenting the page with the manifest's
presentation and declaring every capability, on `IPHONE_VIEWPORT` of `@skkuverse/miniapp/testing`. It answers
every request with `null`.

## What it does not see

A run passes a page it could not watch break a rule. These causes stay out of its reach:

- N1. The runner clicks `<a href>`, `<button>`, `[role="button"]` and `<input>` buttons. A
  `<div onClick>` is never clicked. Controls are clicked by their place in DOM order, so a
  control a click puts in the place of the clicked one, without a navigation, is never
  clicked. A load or click counts as settled when the page has no task above background priority left and
  150 ms pass with no request, message or DOM change, so a navigation a timer fires later,
  such as 1 s after a click, is missed.
- N1 and N3. Routes are tracked by path. A hash route such as `#/settings` is the same
  route as `/`, and a route reached only by typed input is never found.
- N2. A key read any other way, such as `Object.fromEntries(new URLSearchParams(location.search)).debug`
  or a loop over the parameters, is not found. A key the page reads after it settles, such
  as inside a 500 ms timer, changes nothing the runner compares.
- N6. It is N1 and N2 on a game, with their misses, and the runner never taps a canvas, so a
  navigation only a tap on the canvas starts is not seen. N2's comparison holds the page's text,
  its posted messages and its requests, and the runner hashes no canvas, so a debug switch such
  as `?god=1` that changes only what a canvas draws is not seen on a game that draws everything
  there. A game's headers allow connections to its own origin and the origins of an `http`
  backend only. A connection to any other origin is blocked and reported as an N4 finding
  (`connect-src`); a resource another directive blocks, such as an image, is a `warn` line.
  Only a blocked script (`script-src`) stops the run with exit 2.
- P1. It judges the messages the page posts while the runner watches, and for a game the ones
  its pause, resume and back handlers post. The runner fakes no clock and plays no game, so a
  message posted on a path that only long play reaches, such as a game-over screen a player
  gets to after a minute, or after the app has delivered other events, is not seen. A message
  the page posts only after the runner has stopped is not seen either.
- P2. The host is installed before the page loads, so a page that waits well for a host that
  comes late is not judged. Only what the page posts by the end of its first load counts. A shell page is not held to it.
- N4. A request a Worker or the browser makes outside the page's routing, such as a
  WebSocket from a Worker, is refused and printed as a `warn` line, not judged. So is an
  `RTCPeerConnection` the page creates: its ICE servers are named in a `warn` line, and
  one created in a frame is not named. A beacon or an image to another origin is aborted
  and not judged. A `Cookie` header the browser adds
  from its own store never appears, because every request to another origin is stopped
  before it is sent.

## Tell it about operator pages and query parameters

Two optional fields of a miniapp's entry in `deploy.config.json` stop a finding that is
not a bug:

```json
{
  "apps": {
    "club": {
      "project": "miniapp-club",
      "operatorPaths": ["/admin"],
      "queryParams": ["tab"]
    }
  }
}
```

- `operatorPaths` lists operator pages, which the spec lets render outside `<MiniappRoot>`.
  N3 skips each path and every route under it: `/admin` covers `/admin` and
  `/admin/members`, not `/admin.html`, which is another path to list. Each path starts
  with `/`, names at least one segment, and is a pathname as a browser reports it. So the
  run exits 2 on `/` and the empty string (every route), on `admin`, `/admin*` or `/a/../b`,
  and on a path with a character a browser escapes, which no route can match. Write such
  a path percent-encoded, as `/%EA%B4%80%EB%A6%AC`. The operator still reviews that such a
  page requires a token.
- `queryParams` lists query keys that are part of the miniapp, such as a deep link to a
  tab. N2 does not load the page with them.

Neither field silences a rule without a trace. The run prints a `warn` line for every path
and every key it skips, and the N3 path list names the routes the crawl reached under each
one. `miniapp-cli check` validates both fields with the rest of `deploy.config.json`.

`--dir` reads neither field, because a folder outside a repository has no config entry.

## Read the result

The command ends with one of three exit codes:

- `0` when every package keeps the rules its presentation is held to, and after `--help`.
- `1` when a package breaks a rule. Each finding names the rule and what the page did.
- `2` when the runner could not judge, and stderr says why: a usage error, an invalid
  `deploy.config.json`, a folder with no build, a package with no manifest or one that does
  not parse, no Chromium, a page whose script the production CSP blocks, a page that stops answering, a page that renders or requests differently on two plain loads, or a backend the
  CORS check cannot reach.

With `--json`, stdout holds one JSON array and nothing else, a finding to a line, as
`miniapp-cli check --json` prints it. A run with no finding prints `[]`. Each finding has
the fields of `check --json`: `id`, `rule`, `level`, `message` and `spec`, the heading of the
spec that defines the rule. A run that exits 2 prints no array.

```json
{"id":"club","rule":"N1","level":"error","message":"a click on <a> \"site\" in / navigated to https://example.org/ with no link.open for it. Inside the app, leave the page through Link.open() or Link.handleClick()","spec":"docs/reference/miniapp-spec.md#page"}
```

A finding with the level `warn` does not fail the run. The runner prints one for each
`operatorPaths` path and `queryParams` key it skipped, for a simple `POST` whose CORS it did
not check, for a resource another directive of the production CSP blocked, such as an image, for a connection its proxy refused and an `RTCPeerConnection` it kept from
sending, in any of its loads, and when it stopped early, after
`MAX_CLICKS` clicks in one route or after `MAX_ROUTES` routes, both in
[`src/session.ts`](https://github.com/spencer0124/skkuverse-miniapp/blob/main/packages/miniapp-contract/src/session.ts).

## See what the runner sees

`miniapp-contract serve <id>` (or `serve --dir <path>`) serves a build the way a run does
and prints its address. Open it in a browser to click through the page under the
production CSP. Add `--port <n>` to pick the port.

## Why a browser, and what it costs

[ADR 0004](https://github.com/spencer0124/skkuverse-miniapp/blob/main/docs/decisions/0004-run-miniapp-contracts-in-a-browser.md)
explains why these rules run in Chromium, and
[ADR 0005](https://github.com/spencer0124/skkuverse-miniapp/blob/main/docs/decisions/0005-one-kind-with-declared-capabilities.md)
why a game runs there too.
`miniapp-contract install` downloads the headless Chromium of the Playwright version this
package pins into Playwright's own cache. pnpm's `minimumReleaseAge` holds back the
`playwright` package, not that download.
