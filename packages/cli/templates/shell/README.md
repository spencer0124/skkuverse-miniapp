# __ID__

What this miniapp is for, in one or two sentences.

```sh
pnpm --filter ./apps/__ID__ dev        # → http://localhost:5173
pnpm --filter ./apps/__ID__ test
pnpm check __ID__                      # after a build
pnpm contract __ID__                   # after a build: the runtime contract, in Chromium
pnpm ship __ID__ --preview
```

## What it declares

`public/skkuverse.json` is the manifest. It says the page is a `shell` page, which
capabilities the app may grant it, and its backend. A page that calls a domain of
the SDK, such as `Haptic`, lists that domain's capability there, and `check` reads
both together (C1 and C2). Call `App.ready()` once the first screen is drawn.

## Data

Where the content comes from, and how to refresh it.

## Deployment

`pnpm ship __ID__` from a clean `main`. The Pages project (`miniapp-__ID__`) and
the host (`__ID__.mini.skkuverse.com`) come from the root `deploy.config.json` and
the manifest. To list the miniapp in the app, ask the platform maintainers to
register it.
