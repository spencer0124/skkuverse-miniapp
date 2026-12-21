---
title: "@skkuverse/tokens"
type: reference
status: accepted
owner: zoyoong124@gmail.com
last-updated: 2026-11-15
audience: public
---

# @skkuverse/tokens

## Interfaces

- [CssTextStyle](interfaces/CssTextStyle.md)
- [SdsTextStyle](interfaces/SdsTextStyle.md)

## Variables

### CssRadius

> `const` **CssRadius**: `PxScale`\<\{ `full`: `9999`; `lg`: `14`; `md`: `12`; `r0_5`: `2`; `r1`: `4`; `r1_5`: `6`; `r2`: `8`; `r2_5`: `10`; `r3`: `12`; `r3_5`: `14`; `r4`: `16`; `r5`: `20`; `r6`: `24`; `sm`: `8`; `xl`: `16`; `xs`: `4`; \}\>

Radius scale in px. Same keys as `SdsRadius`.

***

### CssSpacing

> `const` **CssSpacing**: `PxScale`\<\{ `base`: `16`; `gutter`: `20`; `lg`: `20`; `md`: `12`; `sm`: `8`; `x0_5`: `2`; `x1`: `4`; `x1_5`: `6`; `x10`: `40`; `x12`: `48`; `x13`: `52`; `x14`: `56`; `x16`: `64`; `x2`: `8`; `x2_5`: `10`; `x3`: `12`; `x3_5`: `14`; `x4`: `16`; `x4_5`: `18`; `x5`: `20`; `x6`: `24`; `x7`: `28`; `x8`: `32`; `x9`: `36`; `xl`: `24`; `xs`: `4`; `xxl`: `32`; `xxs`: `2`; \}\>

Spacing scale in px. Same keys as `SdsSpacing`.

***

### CssTypo

> `const` **CssTypo**: `object`

Every typography level, converted. Same keys as `SdsTypo`.

#### Type Declaration

##### sub10

> **sub10**: [`CssTextStyle`](interfaces/CssTextStyle.md)

##### sub12

> **sub12**: [`CssTextStyle`](interfaces/CssTextStyle.md)

##### sub13

> **sub13**: [`CssTextStyle`](interfaces/CssTextStyle.md)

##### sub5

> **sub5**: [`CssTextStyle`](interfaces/CssTextStyle.md)

##### sub8

> **sub8**: [`CssTextStyle`](interfaces/CssTextStyle.md)

##### t1

> **t1**: [`CssTextStyle`](interfaces/CssTextStyle.md)

##### t2

> **t2**: [`CssTextStyle`](interfaces/CssTextStyle.md)

##### t3

> **t3**: [`CssTextStyle`](interfaces/CssTextStyle.md)

##### t4

> **t4**: [`CssTextStyle`](interfaces/CssTextStyle.md)

##### t5

> **t5**: [`CssTextStyle`](interfaces/CssTextStyle.md)

##### t6

> **t6**: [`CssTextStyle`](interfaces/CssTextStyle.md)

##### t7

> **t7**: [`CssTextStyle`](interfaces/CssTextStyle.md)

***

### SdsColors

> `const` **SdsColors**: `Readonly`\<`Record`\<`"background"` \| `"greyOpacity50"` \| `"greyOpacity200"` \| `"greyOpacity500"` \| `"greyOpacity800"` \| `"greyOpacity900"` \| `"whiteOpacity900"` \| `"scrim"` \| `"scrimGlass"` \| `"grey50"` \| `"grey100"` \| `"grey200"` \| `"grey300"` \| `"grey400"` \| `"grey500"` \| `"grey600"` \| `"grey700"` \| `"grey800"` \| `"grey900"` \| `"blue50"` \| `"blue200"` \| `"blue400"` \| `"blue500"` \| `"blue600"` \| `"blue700"` \| `"red50"` \| `"red500"` \| `"green50"` \| `"green500"` \| `"orange50"` \| `"orange500"` \| `"yellow50"` \| `"yellow400"` \| `"yellow500"` \| `"yellow800"` \| `"yellow900"` \| `"teal50"` \| `"teal500"` \| `"purple500"` \| `"highlight"` \| `"greyBackground"` \| `"layeredBackground"` \| `"floatedBackground"` \| `"brand"` \| `"brandLight"` \| `"brandDark"`, `string`\>\>

***

### SdsRadius

> `const` **SdsRadius**: `object`

#### Type Declaration

##### full

> `readonly` **full**: `9999` = `9999`

##### ~~lg~~

> `readonly` **lg**: `14` = `scale.r3_5`

###### Deprecated

Use `r3_5`.

##### ~~md~~

> `readonly` **md**: `12` = `scale.r3`

###### Deprecated

Use `r3`.

##### r0\_5

> `readonly` **r0\_5**: `2` = `2`

##### r1

> `readonly` **r1**: `4` = `4`

##### r1\_5

> `readonly` **r1\_5**: `6` = `6`

##### r2

> `readonly` **r2**: `8` = `8`

##### r2\_5

> `readonly` **r2\_5**: `10` = `10`

##### r3

> `readonly` **r3**: `12` = `12`

##### r3\_5

> `readonly` **r3\_5**: `14` = `14`

##### r4

> `readonly` **r4**: `16` = `16`

##### r5

> `readonly` **r5**: `20` = `20`

##### r6

> `readonly` **r6**: `24` = `24`

##### ~~sm~~

> `readonly` **sm**: `8` = `scale.r2`

###### Deprecated

Use `r2`.

##### ~~xl~~

> `readonly` **xl**: `16` = `scale.r4`

###### Deprecated

Use `r4`.

##### ~~xs~~

> `readonly` **xs**: `4` = `scale.r1`

###### Deprecated

Use `r1`.

***

### SdsSpacing

> `const` **SdsSpacing**: `object`

#### Type Declaration

##### ~~base~~

> `readonly` **base**: `16` = `scale.x4`

###### Deprecated

Use `x4`.

##### gutter

> `readonly` **gutter**: `20` = `scale.x5`

##### ~~lg~~

> `readonly` **lg**: `20` = `scale.x5`

###### Deprecated

Use `x5`.

##### ~~md~~

> `readonly` **md**: `12` = `scale.x3`

###### Deprecated

Use `x3`.

##### ~~sm~~

> `readonly` **sm**: `8` = `scale.x2`

###### Deprecated

Use `x2`.

##### x0\_5

> `readonly` **x0\_5**: `2` = `2`

##### x1

> `readonly` **x1**: `4` = `4`

##### x1\_5

> `readonly` **x1\_5**: `6` = `6`

##### x10

> `readonly` **x10**: `40` = `40`

##### x12

> `readonly` **x12**: `48` = `48`

##### x13

> `readonly` **x13**: `52` = `52`

##### x14

> `readonly` **x14**: `56` = `56`

##### x16

> `readonly` **x16**: `64` = `64`

##### x2

> `readonly` **x2**: `8` = `8`

##### x2\_5

> `readonly` **x2\_5**: `10` = `10`

##### x3

> `readonly` **x3**: `12` = `12`

##### x3\_5

> `readonly` **x3\_5**: `14` = `14`

##### x4

> `readonly` **x4**: `16` = `16`

##### x4\_5

> `readonly` **x4\_5**: `18` = `18`

##### x5

> `readonly` **x5**: `20` = `20`

##### x6

> `readonly` **x6**: `24` = `24`

##### x7

> `readonly` **x7**: `28` = `28`

##### x8

> `readonly` **x8**: `32` = `32`

##### x9

> `readonly` **x9**: `36` = `36`

##### ~~xl~~

> `readonly` **xl**: `24` = `scale.x6`

###### Deprecated

Use `x6`.

##### ~~xs~~

> `readonly` **xs**: `4` = `scale.x1`

###### Deprecated

Use `x1`.

##### ~~xxl~~

> `readonly` **xxl**: `32` = `scale.x8`

###### Deprecated

Use `x8`.

##### ~~xxs~~

> `readonly` **xxs**: `2` = `scale.x0_5`

###### Deprecated

Use `x0_5`.

***

### SdsTypo

> `const` **SdsTypo**: `{ readonly [K in TextName]: SdsTextStyle }`

## Functions

- [textStyleToCss](functions/textStyleToCss.md)
