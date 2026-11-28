---
"@skkuverse/miniapp": minor
---

Three domains join the SDK: `Backend`, `Ads` and `Leaderboard`. A game can submit a score to its own server function, offer a rewarded continue, and open the app's ranking screen.

`Backend.call(fn, data, { signal, timeoutMs })` calls one of the manifest's `backend.functions` through the app, which holds the credential, so the page imports no Firebase SDK. It resolves with what the function returned, including a refusal the function decides, such as an implausible score. It rejects with `not_declared` for a name the app does not list, with `backend` and `data.code` when the transport or the function failed, and with `timeout`, `cancelled` or `internal` as any request does. The result is `unknown`: the page narrows it.

`Ads.showRewarded({ placement, signal })` resolves `{ granted: true, rewardId }` or `{ granted: false, reason }`, with `reason` one of `dismissed`, `no_fill`, `rate_limited` or `unavailable`. The page draws the offer and the app runs the ad and decides the grant. A page grants a reward only for `granted: true`, and hands the `rewardId` to its own backend. An answer that is not exactly an outcome rejects with `internal` and grants nothing. A placement is a label the page chooses, `^[a-z][a-z0-9-]{0,31}$`, and the manifest does not declare it. `Ads.isAvailable(placement)` and `Ads.subscribeAvailability(placement, handler)` follow the new host event `ads.availability { placement, available }`, so a page offers an ad only while one is ready. The SDK remembers the last value from the handshake on, so a page that asks late still learns it. `./protocol` exports `PLACEMENT_PATTERN`, `REWARD_DECLINES`, `parseRewardOutcome` and the `RewardOutcome` and `RewardDecline` types.

`Leaderboard.open()` opens the app's native ranking, with the new `leaderboard` capability. It is a notification: the page is hidden while the ranking shows, so the app sends `app.visibility { visible: false }`, and `{ visible: true }` when the player returns. `CAPABILITIES` gains `leaderboard`, `leaderboard.open` joins `METHODS`, and the manifest schema accepts it.

A request the page gives up on now tells the app. When the ack window ends with no ack, and when the method's timeout ends after an ack, the SDK posts `{ cancel: { id } }` as it already did for an aborted `signal`. The app drops a request it has not started, so no ad is shown for a page that has gone. A callable that already ran is not undone, and an ad that has started showing keeps its grant.

`ads.showRewarded` has no timeout after its ack, so a watched ad is never voided by a clock: `METHODS` types `timeoutMs` as `number | null`, and `null` waits for the response or for `signal`. The app owes the ack on receipt and exactly one response after it.

`@skkuverse/miniapp/game/ui` gains `createRewardedOfferScreen`: the reward in plain words, a button to watch and a button to decline. The watch button is off while no ad is ready, and the screen says why. An ad never starts by itself, and a double press asks for one. The spec gains the ad rules A1 to A6.

`createFakeHost` from `./testing` gains `backend`, a stub for each function the manifest lists, which a `CallableError` can fail; `ads`, with the outcome of each ad and the placements that have an ad loaded; and `leaderboardOpen` with `closeLeaderboard()`. A request for a function no stub names is refused with `not_declared`. The host remembers a `cancel` and answers nothing for that request, drops an ad that has not started and keeps the grant of one that has, and lists every grant in `grants`. The new failure mode `{ lateMs }` takes a request late, to show that a request cancelled before then is dropped. A host with no script answers every ad `{ granted: false, reason: 'unavailable' }`.
