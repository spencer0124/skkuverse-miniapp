---
title: Add A Bridge Method
type: how-to
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-28
audience: internal
---

# Add a bridge method

> Adding a feature a miniapp asks the app for, such as a rewarded ad or a sign-in token, from the protocol entry through to the release order. For whoever extends the SDK.

## Overview

A method is one entry in the `METHODS` registry, one SDK wrapper, and one handler in the app. The envelope does not change. Names are `<namespace>.<verb>`, for example `ads.showRewarded`.

- **Notification**: the page sends and forgets. Use it when the page never needs to know what happened.
- **Request**: the app answers exactly once. Use it when the page needs a result, a refusal or a failure.

## Prerequisites

- Read the [protocol](../reference/protocol.md), especially its rules.
- Decide what the server must confirm. A page can forge any message, and a page can be told anything by a forged app. Anything that grants value, such as a reward, a ranking or an identity, is verified by a server, never by an app response the page relays.

## Steps

1. **Declare it.** Add one entry to `METHODS` in `packages/miniapp/src/protocol/methods.ts`, and its guard to `guards` in `params.ts`.
   - `grant` is the capability a manifest declares to unlock it, or `game` for a method of the game lifecycle. A new capability is a name in `CAPABILITIES` in `capability.ts`, and every capability must unlock at least one method.
   - `kind: 'notify'` for a notification, which carries no timeout. `kind: 'request'` for a request, which needs `timeoutMs`: seconds for data, minutes for anything the user watches or types.
   - `maxParamsBytes` is the limit on `JSON.stringify(params)` in UTF-8 bytes. The guard returns the params rebuilt from their declared fields, or null.
   - Put a comment above the entry. Its first sentence is the Notes column of the table in the protocol reference.
2. **Wrap it.** Add a typed function in `packages/miniapp/src/sdk/` and export it from `src/index.ts`.
   - Check `isGranted(method)` first, and give a browser fallback or a clear `unsupported` path.
   - Requests go through `request(method, params, { timeoutMs })`, and the method's own timeout applies when you pass none.
3. **Test it.** Add the method's valid and invalid params to `CASES` in `test/methods.test.ts`, which then tests its guard and its limit, and a transport case in `test/sdk.test.ts`. Run `pnpm build && pnpm typecheck && pnpm test && pnpm lint`.
4. **Document it.** Run `pnpm docs:gen`. The tables in [protocol](../reference/protocol.md) come from `METHODS`, and a notification with no SDK sender fails the run.
5. **Release the SDK.** Add a `minor` changeset and follow [release-packages](release-packages.md).
6. **Implement it in the app.** In skkuverse-app, handle the method in `apps/mobile/src/features/mini-app/dispatch.ts`.
   - Grant it with `grantState(entry, page)` from the registry, so a page that does not declare its capability is refused with that state.
   - Answer every request exactly once, including errors.
   - Bump `@skkuverse/miniapp` there so `parseMessage` knows the new method.
7. **Ship the app before relying on it.** A page must check `hasCapability(capability)` before offering the feature. An older app reports the capability `unsupported`, and a page built for it still runs, reduced.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| A request always rejects with `not_declared` | The page's manifest does not declare the method's capability | Declare it in the manifest the registry holds |
| A request always rejects with `unsupported` | The page declares the capability and the app cannot serve it | Ship the app that handles the method |
| A request always rejects with `timeout` | The app never answers it | Every branch of the handler must reply, errors included |
| A notification is silently dropped | Its params fail the guard in `METHODS`, or are over the method's limit, or the app's `parseMessage` is from an older SDK | Check the params; bump the SDK in the app |
| A request rejects with `invalid_params` | Its params fail the method's guard | Check the params against the table in the protocol reference |

## Related

- [protocol](../reference/protocol.md) — the envelope, rules and method tables
- [architecture](../explanation/architecture.md) — where the dispatcher sits
