---
title: Add A Bridge Method
type: how-to
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-29
audience: internal
---

# Add a bridge method

> Adding a feature a miniapp asks the app for, such as a rewarded ad or a sign-in token, from the protocol entry through to the release order. For whoever extends the SDK.

## Overview

A method is one entry in the `METHODS` registry, one call on an SDK domain, and one handler in the app. The envelope does not change. Names are `<namespace>.<verb>`, for example `ads.showRewarded`.

- **Notification**: the page sends and forgets. Use it when the page never needs to know what happened.
- **Request**: the app answers exactly once. Use it when the page needs a result, a refusal or a failure.

## Prerequisites

- Read the [protocol](../reference/protocol.md), especially its rules.
- Decide what the server must confirm. A page can forge any message, and a page can be told anything by a forged app. Anything that grants value, such as points, a prize, a ranking or an identity, is verified by a server, never by an app response the page relays.

## Steps

1. **Declare it.** Add one entry to `METHODS` in `packages/miniapp/src/protocol/methods.ts`, and its guard to `guards` in `params.ts`.
   - `grant` is the capability a manifest declares to unlock it, or `every-page` for a method the host serves to any page it hosts, such as `app.close`. A game gets no grant of its own: its `presentation` picks the bar and unlocks nothing. A new capability is a name in `CAPABILITIES` in `capability.ts`, and every capability must unlock at least one method.
   - `kind: 'notify'` for a notification, which carries no timeout. `kind: 'request'` for a request, which needs `timeoutMs`: seconds for data. `null` is for a request the page cannot time once the host has acked it, because the page is hidden while the host works (`ads.showRewarded`): the page then waits for the response or its `signal`, and the entry says why. The ack window still applies: a host that never acks rejects it with `internal` after two seconds.
   - `maxParamsBytes` is the limit on `JSON.stringify(params)` in UTF-8 bytes. The guard returns the params rebuilt from their declared fields, or null.
   - Put a comment above the entry. Its first sentence is the Notes column of the table in the protocol reference.
2. **Wrap it.** Add a member to a domain in `packages/miniapp/src/sdk/`, such as `Haptic.impact`, or a new domain file with an `isSupported()`, and export the domain from `src/index.ts`.
   - Send with `notify(method, params)` or `request(method, params, { timeoutMs })` from `transport.ts`, and nothing else. They hold the call to what the host serves before any message leaves the page: `not_ready` before `App.ready()` resolves, `not_declared` or `unsupported` for a capability the host does not grant, and `invalid_params` for params over the limit or refused by the guard. A domain adds no check of its own and no browser fallback.
   - `isSupported()` reads whether a call would pass the gate now, which is once `App.ready()` has resolved and the host grants it, with `isCallable(method)`. Hooks follow it through `onReadyChange`.
   - A request's own timeout applies when you pass none.
3. **Test it.** Add the method's valid and invalid params to `CASES` in `test/methods.test.ts`, which then tests its guard and its limit, and a case through the fake host in `test/domains.test.ts`. A request method also needs its result in `ResultOf` in `methods.ts`, and `RequestResults`, which derives from it, types its handler in `createFakeHost`'s `handlers`. Give it a default answer in the fake host's `UNSCRIPTED`, which a request with no handler gets. Run `pnpm build && pnpm typecheck && pnpm test && pnpm lint`.
4. **Document it.** Run `pnpm docs:gen`. The tables in [protocol](../reference/protocol.md) come from `METHODS`, and a notification with no SDK sender fails the run.
5. **Release the SDK.** Add a `minor` changeset and follow [release-packages](release-packages.md).
6. **Implement it in the app.** In skkuverse-app, handle the method in `apps/mobile/src/features/mini-app/dispatch.ts`.
   - Grant it with `grantState(entry, page)` from the registry, so a page that does not declare its capability is refused with that state.
   - Ack every request once it parses, is granted and passes its guard, then answer it exactly once, including errors. A refusal gets the response and no ack.
   - Bump `@skkuverse/miniapp` there so `parseMessage` knows the new method.
7. **Ship the app before relying on it.** A page must check the domain's `isSupported()` before offering the feature. An older app reports the capability `unsupported`, and a page built for it still runs, reduced.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| A request always rejects with `not_declared` | The page's manifest does not declare the method's capability | Declare it in the manifest the registry holds |
| A request always rejects with `unsupported` | The page declares the capability and the app cannot serve it | Ship the app that handles the method |
| A request always rejects with `timeout` | The app acks it and never answers | Every branch of the handler must reply, errors included |
| A request rejects with `internal` when the ack window ends | The app never acks it | Send the ack as soon as the request parses, is granted and passes its guard |
| A call throws `invalid_params` before it is sent | Its params fail the guard in `METHODS`, are over the method's limit, or cannot be serialized | Check the params against the table in the protocol reference |
| A notification is silently dropped | The app's `parseMessage` is from an older SDK | Bump the SDK in the app |
| A request rejects with `invalid_params` from the app | A page that did not use the SDK sent params the guard refuses | Check the params against the table in the protocol reference |

## Related

- [protocol](../reference/protocol.md) — the envelope, rules and method tables
- [architecture](../explanation/architecture.md) — where the dispatcher sits
