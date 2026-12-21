/** lineHeight is absolute px (not a ratio). */
export interface SdsTextStyle {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight:
    | '100'
    | '200'
    | '300'
    | '400'
    | '500'
    | '600'
    | '700'
    | '800'
    | '900';
}

const FONT_FAMILY = 'WantedSans';

export const t1: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 30,
  lineHeight: 40,
  fontWeight: '700',
};

export const t2: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 26,
  lineHeight: 35,
  fontWeight: '700',
};

export const t3: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 22,
  lineHeight: 31,
  fontWeight: '700',
};

export const t4: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 20,
  lineHeight: 29,
  fontWeight: '700',
};

export const t5: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 17,
  lineHeight: 25.5,
  fontWeight: '400',
};

export const t6: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 15,
  lineHeight: 22.5,
  fontWeight: '400',
};

export const t7: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 13,
  lineHeight: 19.5,
  fontWeight: '400',
};

export const sub5: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 24,
  lineHeight: 33,
  fontWeight: '700',
};

export const sub8: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 19,
  lineHeight: 28,
  fontWeight: '400',
};

export const sub10: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 16,
  lineHeight: 24,
  fontWeight: '400',
};

export const sub12: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 12,
  lineHeight: 18,
  fontWeight: '400',
};

export const sub13: SdsTextStyle = {
  fontFamily: FONT_FAMILY,
  fontSize: 11,
  lineHeight: 16.5,
  fontWeight: '600',
};

export const SdsTypo = {
  t1,
  t2,
  t3,
  t4,
  t5,
  t6,
  t7,
  sub5,
  sub8,
  sub10,
  sub12,
  sub13,
} as const;
