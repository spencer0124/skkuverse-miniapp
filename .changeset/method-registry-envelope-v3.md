---
"@skkuverse/miniapp": minor
---

`./protocol` holds one method registry, `METHODS`, and envelope v3. Each entry names a method, the capability or presentation that unlocks it, its kind, a params guard, a params limit in UTF-8 bytes and, for a request, a timeout. `parseMessage`, the SDK's types, the fake host and the protocol reference read it, so `NOTIFY_METHODS`, `GAME_NOTIFY_METHODS`, `NotifyMethods`, `RequestMethods` and their sibling types are gone. Two request methods join it: `backend.call`, with a 16 KiB limit and a 75 s timeout, and `ads.showRewarded`, with a 120 s timeout. Every other method keeps a 2 KiB limit, now counted in bytes where it was counted in characters.

The envelope gains `cancel { id }` and the error codes `unsupported`, `not_declared`, `not_ready`, `invalid_params`, `timeout`, `cancelled`, `busy`, `rate_limited`, `backend` and `internal`, replacing `denied` and `failed`. An error can carry `data`. `window.skkuverse` is now `{ protocol, presentation, capabilities }`, where `capabilities` gives each capability the state `granted`, `not_declared` or `unsupported`, and `protocol` is 3. The SDK takes a host object of another shape for no host. `getCapabilities().capabilities` is that map, and `hasCapability` takes a capability name. `hostBootstrapScript` takes `presentation` and the map, and `resolveCapabilities` builds the map.

`game.haptic` merges into `haptic.impact`, which takes the seven styles and needs the `haptic` capability, so `GameHapticStyle` is gone. `game.revive` and its `onRevive` handler are gone, `game.init` no longer carries `gameProtocol`, and `GAME_PROTOCOL` is gone with `FakeHost.revive()` and the `one-over-per-run` allowance for a revive. `app.ready` and `shell.set` need the `shell` capability.

`./protocol` exports `callableName(id, fn)`, `mini_<id with "-" as "_">_<fn>`, with `ID_PATTERN` and `FUNCTION_NAME_PATTERN`, and `CAPABILITIES` and `Capability` move there from `./manifest`, which still exports them. `./manifest` refuses a function whose callable name passes the 63 characters Cloud Functions allows.

`createFakeHost` takes `presentation`, `capabilities` (what the manifest declares) and `unsupported`, in place of a list of method names. It answers a request for a method whose capability is not `granted` with that state as the error code, and `invalid_params` or `unsupported` for params its guard refuses or a method it does not list. A failure mode is an error code, `'timeout'` or `{ slowMs }`, and names a request method.
