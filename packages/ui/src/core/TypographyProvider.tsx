import React, { type PropsWithChildren } from 'react';
import { typographyMap, type TypographyKeys, type TypographyStyle } from '../foundation/typography';

export type TypographyMap = Record<TypographyKeys, TypographyStyle>;

export interface TypographyTheme {
  typography: TypographyMap;
}

const fixedTypography: TypographyTheme = {
  typography: typographyMap,
};

export function TypographyProvider({ children }: PropsWithChildren) {
  return <>{children}</>;
}

export function useTypographyTheme(): TypographyTheme {
  return fixedTypography;
}
