import { SdsTypo as appTypo, type SdsTextStyle } from './sds/typography';

export type { SdsTextStyle } from './sds/typography';

type TextName = 't1' | 't2' | 't3' | 't4' | 't5' | 't6' | 't7' | 'sub5' | 'sub8' | 'sub10' | 'sub12' | 'sub13';

export const SdsTypo: { readonly [K in TextName]: SdsTextStyle } = {
  t1: appTypo.t13Bold,
  t2: appTypo.t11Bold,
  t3: appTypo.t10Bold,
  t4: appTypo.t9Bold,
  t5: appTypo.t7Regular,
  t6: appTypo.t5Regular,
  t7: appTypo.t3Regular,
  sub5: { ...appTypo.t9Bold, fontSize: 24, lineHeight: 33 },
  sub8: { ...appTypo.t7Regular, fontSize: 19, lineHeight: 28 },
  sub10: appTypo.t6Regular,
  sub12: appTypo.t2Regular,
  sub13: appTypo.t1SemiBold,
};
