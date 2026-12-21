import React, { type PropsWithChildren } from 'react';
import type { ColorPreference } from '../foundation/colors';
import { AdaptiveColorProvider } from './AdaptiveColorProvider';
import { OverlayProvider } from './OverlayProvider';
import { ThemeProvider, type ThemeProviderProps } from './ThemeProvider';

export interface SDSProviderProps extends ThemeProviderProps {
  /** Light or dark color scheme. @default 'light' */
  colorPreference?: ColorPreference;
}

export function SDSProvider({
  colorPreference = 'light',
  token,
  children,
}: PropsWithChildren<SDSProviderProps>) {
  return (
    <AdaptiveColorProvider colorPreference={colorPreference}>
      <ThemeProvider token={token}>
        <OverlayProvider>{children}</OverlayProvider>
      </ThemeProvider>
    </AdaptiveColorProvider>
  );
}
