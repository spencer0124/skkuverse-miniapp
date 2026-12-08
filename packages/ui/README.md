# @skkuverse/ui

[![npm](https://img.shields.io/npm/v/@skkuverse/ui?logo=npm)](https://www.npmjs.com/package/@skkuverse/ui) [![Apache-2.0 License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/spencer0124/skkuverse-miniapp/blob/main/LICENSE)

The web port of the SKKU Design System (SDS), the design system of the skkuverse app, so a miniapp looks like the app it runs in.

## Features

- **One provider.** `SDSProvider` sets up color, typography, theme and overlays for everything under it.
- **Light and dark.** `colorPreference` picks the color scheme, and the components take their colors from it.
- **The app's components, for the web.** Buttons, list rows, text fields, checkboxes, radios, switches, tabs, segmented controls, dropdowns, dialogs, bottom sheets, toasts, a navbar, result and error pages, skeletons and more. Props follow the app's components where the DOM allows: `Button` takes its color variant as `color`, because `type` on a button element is the HTML button type, so the app's `type="danger"` is `color="danger"` here.
- **Theming.** `ThemeProvider` takes a seed token, and `useTheme`, `useAdaptive` and `useTypographyTheme` read the current values.
- **Tokens from one source.** Colors, typography, spacing and radius come from `@skkuverse/tokens`, the web copy of the app's token files.
- **Lottie on demand.** `LottiePlayer` loads `lottie-web` only when a page plays an animation, and plays it without `eval`, so it runs under a strict CSP.

## Install

```sh
pnpm add @skkuverse/ui
```

Requires React 19 and React DOM 19.

## Quick start

Wrap the page in `SDSProvider` and use the components.

```tsx
import { SDSProvider, Button } from '@skkuverse/ui';

export function Start({ go }: { go: () => void }) {
  return (
    <SDSProvider colorPreference="light">
      <Button color="primary" onClick={go}>Start</Button>
    </SDSProvider>
  );
}
```

The `style` prop of a component takes `React.CSSProperties`, where the app's component takes a React Native style.

## Related

- [`@skkuverse/miniapp`](https://www.npmjs.com/package/@skkuverse/miniapp): the SDK, whose `./react/ui` entry holds SDS-styled components built on this package
- [`@skkuverse/tokens`](https://www.npmjs.com/package/@skkuverse/tokens): the design tokens underneath
- [API reference](https://github.com/spencer0124/skkuverse-miniapp/blob/main/docs/reference/api/README.md), generated from the source
