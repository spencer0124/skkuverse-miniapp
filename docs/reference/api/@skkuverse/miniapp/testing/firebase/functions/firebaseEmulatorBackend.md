---
title: "@skkuverse/miniapp/testing/firebase firebaseEmulatorBackend (function)"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# Function: firebaseEmulatorBackend()

> **firebaseEmulatorBackend**(`options`): (`params`, `context`) => `Promise`\<`unknown`\>

A `backend.call` handler that calls the callables on a running Firebase Functions emulator, for
`createFakeHost({ handlers: { 'backend.call': firebaseEmulatorBackend({ projectId, region }) } })`. A page then runs
end to end in a browser with its backend, and no app.

It POSTs `{ "data": … }` to `http://<host>:<port>/<projectId>/<region>/<callableName(id, fn)>`, with `id` the
manifest's, as the app's host does for a page. It resolves the response's `result`, and throws a `CallableError`
whose `code` is the error's status as Firebase's client names it (`permission-denied`), so the page's
`Backend.call` rejects with `backend` and that `data.code`. A transport failure is `unavailable`, and a response
that is not a callable's is `internal`. A browser reports a callable the emulator does not have as a failed fetch,
because the emulator's 404 carries no CORS headers, so it is `unavailable` there too.

It uses `fetch` and the callable HTTP protocol, never the `firebase` package, so this entry adds no dependency.

## Parameters

### options

[`FirebaseEmulatorOptions`](../interfaces/FirebaseEmulatorOptions.md)

## Returns

(`params`, `context`) => `Promise`\<`unknown`\>
