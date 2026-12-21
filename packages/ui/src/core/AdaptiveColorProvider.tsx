import React, { createContext, useContext, useMemo, type PropsWithChildren } from 'react';
import { getAdaptiveColors, type ColorPreference } from '../foundation/colors';

type AdaptiveColors = ReturnType<typeof getAdaptiveColors>;

const AdaptiveColorContext = createContext<AdaptiveColors>(getAdaptiveColors('light'));

interface Props {
  colorPreference: ColorPreference;
}

export function AdaptiveColorProvider({
  colorPreference,
  children,
}: PropsWithChildren<Props>) {
  const colors = useMemo(() => getAdaptiveColors(colorPreference), [colorPreference]);

  return (
    <AdaptiveColorContext.Provider value={colors}>
      {children}
    </AdaptiveColorContext.Provider>
  );
}

export function useAdaptive(): AdaptiveColors {
  return useContext(AdaptiveColorContext);
}
