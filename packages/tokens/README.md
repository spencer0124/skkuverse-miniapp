# @skkuverse/tokens

[![npm](https://img.shields.io/npm/v/@skkuverse/tokens?logo=npm)](https://www.npmjs.com/package/@skkuverse/tokens) [![Apache-2.0 License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/spencer0124/skkuverse-miniapp/blob/main/LICENSE)

SKKU Design System tokens for the web: the colors, typography, spacing and radius of the skkuverse app, and helpers that turn them into CSS values.

## Features

- **The app's values.** `SdsColors`, `SdsTypo`, `SdsSpacing` and `SdsRadius` are copies of the skkuverse app's token files, so a web page uses the numbers the app uses.
- **CSS-ready.** `CssTypo`, `CssSpacing` and `CssRadius` hold the same tokens in CSS units, and `textStyleToCss` converts one text style.
- **Typed.** Every token is a typed constant, so a typo in a token name fails the type check.
- **No dependencies.** The package imports nothing, and works with or without React.

## Install

```sh
pnpm add @skkuverse/tokens
```

## Usage

```ts
import { SdsColors, CssSpacing } from '@skkuverse/tokens';
```

`@skkuverse/ui` builds its components on these tokens. Use this package on its own when a page styles itself without the components.
