---
"@skkuverse/miniapp-cli": patch
---

`check` reads the props of `<MiniappRoot>` (R2, R3) with the TypeScript parser. A `>` in an earlier prop, such as an arrow function, a comparison or a string, no longer hides the `id` and `browser` props after it, so a conforming page no longer fails R2 and R3. A `data-id` prop is no longer read as the `id`, and `<MiniappRoot>` written inside a string is no longer taken for the root the page renders.
