import { SdsTypo, type SdsTextStyle } from '@skkuverse/tokens';

export const fontWeightMap = {
  thin: '100',
  extraLight: '200',
  light: '300',
  normal: '400',
  regular: '400',
  medium: '500',
  semiBold: '600',
  semibold: '600',
  bold: '700',
  extraBold: '800',
  heavy: '900',
  black: '900',
} as const;

export type FontWeightKeys = keyof typeof fontWeightMap;
export type FontWeight = (typeof fontWeightMap)[FontWeightKeys];

export type TypographyKeys =
  | 't1'
  | 't2'
  | 't3'
  | 't4'
  | 't5'
  | 't6'
  | 't7'
  | 'st1'
  | 'st2'
  | 'st3'
  | 'st4'
  | 'st5'
  | 'st6'
  | 'st7'
  | 'st8'
  | 'st9'
  | 'st10'
  | 'st11'
  | 'st12'
  | 'st13';

export interface TypographyStyle {
  fontSize: number;
  lineHeight: number;
}

const sizeOf = ({ fontSize, lineHeight }: SdsTextStyle): TypographyStyle => ({ fontSize, lineHeight });

export const typographyMap: Record<TypographyKeys, TypographyStyle> = {
  t1: sizeOf(SdsTypo.t1),
  t2: sizeOf(SdsTypo.t2),
  t3: sizeOf(SdsTypo.t3),
  t4: sizeOf(SdsTypo.t4),
  t5: sizeOf(SdsTypo.t5),
  t6: sizeOf(SdsTypo.t6),
  t7: sizeOf(SdsTypo.t7),

  st1: { fontSize: 28, lineHeight: 38 },
  st2: { fontSize: 27, lineHeight: 37 },
  st3: sizeOf(SdsTypo.t2),
  st4: sizeOf(SdsTypo.sub5),
  st5: { fontSize: 23, lineHeight: 32 },
  st6: sizeOf(SdsTypo.t3),
  st7: { fontSize: 21, lineHeight: 30 },
  st8: sizeOf(SdsTypo.sub8),
  st9: { fontSize: 18, lineHeight: 27 },
  st10: sizeOf(SdsTypo.sub10),
  st11: { fontSize: 14, lineHeight: 21 },
  st12: sizeOf(SdsTypo.sub12),
  st13: sizeOf(SdsTypo.sub13),
};

export const FONT_FAMILY = 'WantedSans';

/** The `font-family` every component sets: WantedSans, then the system's sans-serif face on a page that loads no WantedSans. */
export const FONT_STACK = `${FONT_FAMILY}, system-ui, sans-serif`;

/** @deprecated Every weight maps to `FONT_FAMILY`. Set `fontFamily` to `FONT_STACK` and the weight with `fontWeightMap`. */
export const fontFamilyByWeight: Record<FontWeightKeys, string> = {
  thin: FONT_FAMILY,
  extraLight: FONT_FAMILY,
  light: FONT_FAMILY,
  normal: FONT_FAMILY,
  regular: FONT_FAMILY,
  medium: FONT_FAMILY,
  semiBold: FONT_FAMILY,
  semibold: FONT_FAMILY,
  bold: FONT_FAMILY,
  extraBold: FONT_FAMILY,
  heavy: FONT_FAMILY,
  black: FONT_FAMILY,
};
