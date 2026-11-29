---
title: Test A Miniapp Without The App
type: how-to
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-29
audience: public
---

# Test a miniapp without the app

> Testing what a miniapp or a game page sends to the app, in vitest or from the command line, with no phone and no app build. For anyone building a miniapp or a game.

## Overview

`@skkuverse/miniapp/testing` stands in for the app. `createFakeHost()` is built from the page's manifest, the handlers for the requests it answers and the failures it plays. It speaks the app's JSON wire in both directions and records every message, so a test asserts on the envelope the page sends and receives. It defines `window.skkuverse` by a call, so the same host runs in a browser under `default-src 'self'` with no `unsafe-eval`. `checkGameContract()` reads the record and names each rule of the protocol the page broke.

## Prerequisites

- `@skkuverse/miniapp` and `vitest` installed in the package under test.
- For the command-line check, a built game under `games/<id>`.
- For the emulator step, Node 22 or later and the Firebase CLI's Functions emulator, with a callable named `mini_<id>_<function>`.

## Steps

1. **Write a test that installs the fake host.** In this test, the calls to `bootGame` and `Haptic.impact` stand in for a game page's own code. Replace them with the code that starts your page, so that `host.log` records what the page sends. The `manifest` is what the registry holds for the page: the host grants only the capabilities it declares.

   ```ts
   import { afterEach, expect, it, vi } from 'vitest';
   import { App, Haptic } from '@skkuverse/miniapp';
   import { bootGame } from '@skkuverse/miniapp/game';
   import { checkGameContract, createFakeHost } from '@skkuverse/miniapp/testing';

   afterEach(() => vi.unstubAllGlobals());

   it('keeps the game contract and pauses when the page is hidden', async () => {
     vi.stubGlobal('window', new EventTarget());
     const host = createFakeHost({ manifest: { presentation: 'game', capabilities: ['haptic'] } });
     host.install();
     const onPause = vi.fn();
     const stop = bootGame({ onPause });
     await host.flush();
     await App.ready();
     Haptic.impact('light');
     host.visibility(false);
     expect(onPause).toHaveBeenCalledTimes(1);
     expect(host.methods()).toEqual(['app.ready', 'haptic.impact']);
     expect(checkGameContract(host.log)).toEqual([]);
     stop();
   });
   ```

   The example stubs `window` because the page guard pins the clock and the timers on `window` for good, and the test's node environment has no `window` to pin them on. A miniapp test asserts on `host.log` the same way: each entry holds the JSON that crossed, in `raw`.
2. **Script what the host answers and does.** A page that calls its backend or offers a rewarded ad needs the capability in its manifest and a handler for the request. `failures` plays what a host does when the work goes wrong, and `hostDelayMs` makes the host appear after the page booted, as Android's WebView can:

   ```ts
   import { CallableError, createFakeHost } from '@skkuverse/miniapp/testing';

   const host = createFakeHost({
     manifest: {
       id: 'wave-run',
       presentation: 'game',
       capabilities: ['backend', 'ads.rewarded'],
       backend: { kind: 'firebase', functions: ['submit'] },
     },
     handlers: {
       'backend.call': ({ data }) => {
         if (typeof data !== 'object' || data === null) throw new CallableError('invalid-argument');
         return { accepted: true };
       },
       'ads.showRewarded': () => ({ granted: false, reason: 'dismissed' }),
     },
     failures: { 'backend.call': { slowMs: 2_000 } },
     hostDelayMs: 500,
   });
   host.install();
   ```

   A handler is typed by its method: it takes the request's params and returns the response's result. [protocol.md](../reference/protocol.md#what-a-fake-host-is-built-from) lists every option and every failure.
3. **Run the page in a browser, with its backend and no app.** Install the fake host before the page's own script runs, in the development entry, and point `backend.call` at the Functions emulator. The handler POSTs the page's data to the callable `mini_<id>_<function>` and gives the page its result, or the callable's own error code. Start the emulator in the project that holds the functions, with a project id that starts with `demo-`, which needs no login:

   ```sh
   firebase emulators:start --only functions --project demo-skkuverse
   ```

   ```ts
   import { createFakeHost } from '@skkuverse/miniapp/testing';
   import { firebaseEmulatorBackend } from '@skkuverse/miniapp/testing/firebase';

   const host = createFakeHost({
     manifest: { id: 'wave-run', presentation: 'game', capabilities: ['backend'], backend: { kind: 'firebase', functions: ['submit'] } },
     handlers: { 'backend.call': firebaseEmulatorBackend({ projectId: 'demo-skkuverse', region: 'us-central1' }) },
   });
   host.install();
   ```

   The entry uses `fetch` and the callable HTTP protocol, so it adds no dependency to the page. A page that boots in a browser with this host calls `Backend.call('submit', { score: 1 })` and meets the emulator's answer.
4. **Hold a built game to the contract without a test.** Run `@skkuverse/game-contract` from the repository root after the build:

   ```sh
   pnpm add -Dw @skkuverse/game-contract
   pnpm exec game-contract            # every game under games/
   pnpm exec game-contract <id>       # one game
   ```

   It plays each page once. The host appears a moment after the page loads, the runner presses the button of the first screen and plays for a minute of page time, and it hides the page, shows it again and presses Android's back button along the way. It exits 1 and names each rule a page broke, so a games repository can run it in CI to keep every game to the contract.

## Related

- [Wave run demo](https://spencer0124.github.io/skkuverse-miniapp/examples/wave-run/), a playable game on the fake host, with a live panel of every message the page and the app trade
- [game-contract README](../../packages/game-contract/README.md), for the rules and the exit codes of `game-contract`
- [protocol.md](../reference/protocol.md), for the protocol the contract checks
- [Ship a miniapp](ship-a-miniapp.md), for where a test sits on a miniapp's way to the app
