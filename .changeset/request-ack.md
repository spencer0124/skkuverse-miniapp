---
"@skkuverse/miniapp": minor
---

A request gets an ack, so a page can tell a request the host never took from one it is still working on. The app sends `{ ack: { id } }` once it has accepted a request, and the SDK waits for it for `ACK_TIMEOUT_MS`, 2 s, a new export of `./protocol`. With no ack, the request rejects with `internal` at that mark, where it used to wait 75 s for `backend.call` and 120 s for `ads.showRewarded`. After the ack, the method's timeout counts from the ack. An answer that comes with no ack still settles the request, and a late or repeated ack changes nothing. A host that refuses a request answers it with no ack. `./protocol` exports the `Ack` type, and `HostMessage` includes it. `protocol` stays 3, because the 0.5.0 envelope has not shipped.

`createFakeHost` from `./testing` acks every request it accepts, before it answers. The failure mode `'timeout'` now acks and then never answers, and the new mode `'dropped'` takes the request and sends neither an ack nor an answer. A failure mode of `unsupported`, `not_declared`, `invalid_params`, `busy` or `rate_limited` is a refusal and carries no ack. The host logs each ack as the event `ack`.
