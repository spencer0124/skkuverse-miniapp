---
title: "@skkuverse/miniapp"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# @skkuverse/miniapp

## Classes

- [MiniappError](classes/MiniappError.md)

## Interfaces

- [HostInfo](interfaces/HostInfo.md)
- [Insets](interfaces/Insets.md)
- [LinkOptions](interfaces/LinkOptions.md)
- [ShareOptions](interfaces/ShareOptions.md)
- [ShellConfig](interfaces/ShellConfig.md)

## Type Aliases

### AppEvent

> **AppEvent** = `"app.back"` \| `"app.visibility"`

The events the host sends every page about the app around it.

***

### Chrome

> **Chrome** = `"glass"` \| `"opaque"`

- `glass`: the app's header and bars are translucent Liquid Glass (iOS 26+),
  so a background painted beneath them shows through, blurred.
- `opaque`: they are solid (earlier iOS, Android); nothing beneath shows.

***

### HapticStyle

> **HapticStyle** = `"light"` \| `"medium"` \| `"heavy"` \| `"soft"` \| `"rigid"` \| `"error"` \| `"success"`

`light`, `medium`, `heavy`, `soft` and `rigid` are impact taps. `error` is a
short, hard tap for a slip, not the notification pattern, which is too long
to repeat. `success` is that notification pattern, for a moment that comes
at most once a run.

***

### Method

> **Method** = [`MethodEntry`](protocol/README.md#methodentry)\[`"name"`\]

***

### ReadyOptions

> **ReadyOptions** = `HostWatchOptions`

How long `App.ready` looks for the host, and how often.

***

### ShellPatch

> **ShellPatch** = `Partial`\<`Pick`\<[`ShellConfig`](interfaces/ShellConfig.md), `"header"` \| `"statusBar"` \| `"background"`\>\>

What `shell.set` may change at runtime. `bar` is layout, so manifest only.

***

### Viewport

> **Viewport** = [`Viewport`](protocol/interfaces/Viewport.md)

Where content may go, relative to the WebView.

## Variables

### Analytics

> `const` **Analytics**: `object`

The app's analytics. Needs the `analytics` capability.

#### Type Declaration

##### isSupported

> **isSupported**: () => `boolean`

Whether the app records events for this page: true once `App.ready()` has resolved and the app grants `analytics`.

###### Returns

`boolean`

##### track()

> **track**(`event`, `params?`): `void`

Record an event through the app, beside the app's own events.

###### Parameters

###### event

`string`

###### params?

`Record`\<`string`, `unknown`\>

###### Returns

`void`

***

### App

> `const` **App**: `object`

The page and the app around it. Every page uses it, and no manifest has to
declare it: the host serves it to any page it hosts.

#### Type Declaration

##### canClose

> **canClose**: () => `boolean`

Whether `close()` works now: true once `ready()` has resolved, because `close()` throws `not_ready` before. Unlike
`isSupported()`, which is true as soon as the host object is there. A page draws its leave button on this.

###### Returns

`boolean`

##### info

> **info**: () => [`HostInfo`](interfaces/HostInfo.md) = `hostInfo`

What the host says about this page and each capability, or that no host is there.

What the host says about this page, or that there is no host.

###### Returns

[`HostInfo`](interfaces/HostInfo.md)

##### isSupported

> **isSupported**: () => `boolean`

Whether the page runs inside the app: true once the host object is there, before `ready()` resolves, because
`ready()` is what it opens. A page that calls `close()` waits for `ready()` first.

###### Returns

`boolean`

##### close()

> **close**(): `void`

Close the page.

###### Returns

`void`

##### ready()

> **ready**(`options?`): `Promise`\<[`HostInfo`](interfaces/HostInfo.md)\>

Wait for the host, tell it the page has rendered, and open the page's calls.
Call it once the page has rendered its first screen: the host holds every
event until it hears this, then delivers them in order.

Resolves once the injected host object is there, after sending `app.ready`.
Rejects with `unsupported` when none appears within `waitMs`, as in a plain
browser, so a page can draw its fallback. Every other call throws
`not_ready` until the handshake is done, and every other domain's
`isSupported()` is false until then.

The SDK never stops looking for the host, however late the app injects it
(Android can inject it again after a slow load): after the rejection it
goes on, slowly, and when the host comes it does the handshake itself, so
`isSupported()`, `useSupported` and `onReadyChange` turn on, the events the
host held reach the page, and a call to `ready()` resolves. One search runs
at a time: a call after a rejection takes over from it, with its own
`options`. One page, one handshake: a call while it is pending, or after
it resolved, returns the same promise.

A page that renders inside `MiniappRoot` need not call it: the root does,
once it has mounted.

###### Parameters

###### options?

`HostWatchOptions` = `{}`

###### Returns

`Promise`\<[`HostInfo`](interfaces/HostInfo.md)\>

##### subscribe()

> **subscribe**\<`E`\>(`event`, `handler`): () => `void`

Listen for what happens to the app around the page, and stop with the
function it returns. Needs no `ready()`: the host holds events until the
page's `app.ready`.

`app.visibility` says the page was hidden or shown, so a page that runs a
clock pauses itself while it is hidden. `app.back` says the player pressed
Android's back button, and the page decides what it means. The first
`app.back` subscriber tells the host the page handles the button, and the
last one to stop gives it back: while no one listens, the host does what it
does by default, which is to go back in history or close a shell page and
to ask a game's player to confirm leaving.

###### Type Parameters

###### E

`E` *extends* [`AppEvent`](#appevent)

###### Parameters

###### event

`E`

###### handler

(`data`) => `void`

###### Returns

() => `void`

***

### CampusMap

> `const` **CampusMap**: `object`

The app's campus map. Needs the `map` capability.
WHY: `CampusMap`, not `Map`, which `import { Map }` would shadow in the importing page.

#### Type Declaration

##### isSupported

> **isSupported**: () => `boolean`

Whether the app can open its map on a place: true once `App.ready()` has resolved and the app grants `map`. A
button that asks for it must not be drawn otherwise.

###### Returns

`boolean`

##### openPlace()

> **openPlace**(`place`): `void`

Close this page and open the campus map on one place, sheet up. `place` is
`[<kind>:]<placeId>`, `event:<placeId>` for a festival place: the same
string as the app's `skkuverse://map?place=` link.

###### Parameters

###### place

`string`

###### Returns

`void`

***

### Haptic

> `const` **Haptic**: `object`

The device's haptic engine. Needs the `haptic` capability.

#### Type Declaration

##### isSupported

> **isSupported**: () => `boolean`

Whether the app serves haptic taps to this page: true once `App.ready()` has resolved and the app grants `haptic`.

###### Returns

`boolean`

##### impact()

> **impact**(`style`): `void`

One tap of haptic feedback.

###### Parameters

###### style

[`HapticStyle`](#hapticstyle)

###### Returns

`void`

***

### Link

> `const` **Link**: `object`

Addresses outside the page. Needs the `link` capability.

#### Type Declaration

##### isSupported

> **isSupported**: () => `boolean`

Whether the app opens addresses for this page: true once `App.ready()` has resolved and the app grants `link`.

###### Returns

`boolean`

##### handleClick()

> **handleClick**(`event`, `url`, `options?`): `void`

The click handler for an `<a href target="_blank">` that leaves the page.
Inside the app the tap goes to the app and the default is cancelled; in a
browser the anchor's own `href` does the work, which keeps middle-click,
long-press and popup blockers behaving. So does a tap before `App.ready()`
has resolved, or where the app does not serve `link`: the handler neither
cancels the click nor throws.

###### Parameters

###### event

###### preventDefault

() => `void`

###### url

`string`

###### options?

[`LinkOptions`](interfaces/LinkOptions.md) = `{}`

###### Returns

`void`

##### open()

> **open**(`url`, `options?`): `void`

Open `url` outside this page.

###### Parameters

###### url

`string`

###### options?

[`LinkOptions`](interfaces/LinkOptions.md) = `{}`

###### Returns

`void`

***

### Miniapp

> `const` **Miniapp**: `object`

Other miniapps. Needs the `miniapp` capability.

#### Type Declaration

##### isSupported

> **isSupported**: () => `boolean`

Whether the app can open another miniapp for this page: true once `App.ready()` has resolved and the app grants `miniapp`.

###### Returns

`boolean`

##### open()

> **open**(`target`): `void`

Open another registered miniapp. `target` is `<id>[/path]`, as in `skkuverse://m/<id>`.

###### Parameters

###### target

`string`

###### Returns

`void`

***

### Share

> `const` **Share**: `object`

The app's share sheet. Needs the `share` capability.

#### Type Declaration

##### isSupported

> **isSupported**: () => `boolean`

Whether the app can share for this page: true once `App.ready()` has resolved and the app grants `share`.

###### Returns

`boolean`

##### open()

> **open**(`__namedParameters`): `void`

Open the share sheet on a link. The sheet's outcome is the player's
business: the page is not told whether anything was sent.

###### Parameters

###### \_\_namedParameters

[`ShareOptions`](interfaces/ShareOptions.md)

###### Returns

`void`

***

### Shell

> `const` **Shell**: `object`

The bar the app draws around the page. Needs the `shell` capability.

#### Type Declaration

##### isSupported

> **isSupported**: () => `boolean`

Whether the app lets this page change its bar: true once `App.ready()` has resolved and the app grants `shell`.

###### Returns

`boolean`

##### set()

> **set**(`patch`): `void`

Change the bar mid-session: `header: 'overlay'` to play full-bleed,
`statusBar: 'light'` over a dark scene. The initial bar comes from the
miniapp's `public/skkuverse.json`, so the first frame never waits for this.

###### Parameters

###### patch

[`ShellPatch`](#shellpatch)

###### Returns

`void`

***

### Viewport

> **Viewport**: `object`

Where content may go, relative to the WebView.

#### Type Declaration

##### isSupported

> **isSupported**: () => `boolean` = `isInApp`

Whether the app reports the viewport: true once the host object is there, and reading it needs no `App.ready()`. Outside it every inset is zero.

Whether this page runs inside the skkuverse app. Feature detection, not a
user-agent guess: the app injects `window.skkuverse`, a browser does not.

###### Returns

`boolean`

##### get()

> **get**(): [`Viewport`](protocol/interfaces/Viewport.md)

The current viewport. Prefer the CSS variables (`var(--sv-inset-top)`) for
layout, which the app keeps current; read this for canvas games and other
layout in script.

###### Returns

[`Viewport`](protocol/interfaces/Viewport.md)

##### subscribe()

> **subscribe**(`handler`): () => `void`

Call `handler` with the new viewport whenever it changes: rotation, shell changes. Returns the function that stops it.

###### Parameters

###### handler

(`viewport`) => `void`

###### Returns

() => `void`
