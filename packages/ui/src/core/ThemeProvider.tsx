import React, { createContext, useContext, useMemo } from 'react';
import { SdsColors } from '@skkuverse/tokens';
import { colorSeeds } from '../foundation/colors';

export interface SeedToken {
  color: {
    primary: string;
  };
}

export const defaultSeedToken: SeedToken = {
  color: {
    primary: colorSeeds.primary,
  },
};

export interface ButtonDerivedTheme {
  backgroundFillColor: string;
  textFillColor: string;
  backgroundWeakColor: string;
  textWeakColor: string;
  dimFillColor: string;
  dimWeakColor: string;
  loaderFillColor: string;
  loaderWeakColor: string;
}

export interface DerivedToken {
  button: ButtonDerivedTheme;
}

function hexToRgba(hex: string, alpha: number): string {
  let r = 0, g = 0, b = 0;
  const h = hex.replace('#', '');
  if (h.length === 3) {
    r = parseInt(h.slice(0, 1).repeat(2), 16);
    g = parseInt(h.slice(1, 2).repeat(2), 16);
    b = parseInt(h.slice(2, 3).repeat(2), 16);
  } else if (h.length >= 6) {
    r = parseInt(h.slice(0, 2), 16);
    g = parseInt(h.slice(2, 4), 16);
    b = parseInt(h.slice(4, 6), 16);
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function deriveButtonTheme(seed: SeedToken): ButtonDerivedTheme {
  const primary = seed.color.primary;
  return {
    backgroundFillColor: primary,
    textFillColor: SdsColors.background,
    backgroundWeakColor: SdsColors.grey100,
    textWeakColor: primary,
    dimFillColor: hexToRgba(primary, 0.25),
    dimWeakColor: SdsColors.greyOpacity50,
    loaderFillColor: SdsColors.background,
    loaderWeakColor: primary,
  };
}

function deriveToken(seed: SeedToken): DerivedToken {
  return {
    button: deriveButtonTheme(seed),
  };
}

export type ThemeToken = SeedToken & DerivedToken;

type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

interface ThemeContextValue {
  token: ThemeToken;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  token?: DeepPartial<ThemeToken>;
  children: React.ReactNode;
}

export function ThemeProvider({ token: customToken, children }: ThemeProviderProps) {
  const parentTheme = useContext(ThemeContext);

  const value = useMemo<ThemeContextValue>(() => {
    const baseSeed = parentTheme?.token ?? defaultSeedToken;

    const seed: SeedToken = {
      color: {
        primary: customToken?.color?.primary ?? baseSeed.color.primary,
      },
    };

    const derived = deriveToken(seed);

    const mergedButton: ButtonDerivedTheme = {
      ...derived.button,
      ...(customToken?.button as Partial<ButtonDerivedTheme> | undefined),
    };

    return {
      token: {
        ...seed,
        button: mergedButton,
      },
    };
  }, [customToken, parentTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    const seed = defaultSeedToken;
    return { token: { ...seed, ...deriveToken(seed) } };
  }
  return ctx;
}

export { ThemeContext };
