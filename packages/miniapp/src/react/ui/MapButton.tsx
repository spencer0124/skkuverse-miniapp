import type { ReactNode } from 'react';
import { Button, type ButtonProps } from '@skkuverse/ui';
import { CampusMap } from '../../sdk/campus-map';
import { useSupported } from '../hooks';

export interface MapButtonProps extends Omit<ButtonProps, 'onClick' | 'children'> {
  /** `[<kind>:]<placeId>`, as `CampusMap.openPlace` takes it. */
  place: string;
  children: ReactNode;
}

/**
 * Opens the app's campus map on `place`, closing this page. Renders nothing
 * until the map can be opened, which is once `App.ready()` has resolved and the
 * app serves `map`: in a plain browser there is no map to open, and a button
 * that does nothing is worse than none.
 *
 * Defaults to a full-width weak primary button. Every `Button` prop overrides
 * them; for a different element altogether, use `useSupported(CampusMap)` and
 * `CampusMap.openPlace` directly.
 */
export function MapButton({ place, children, ...rest }: MapButtonProps) {
  const canOpen = useSupported(CampusMap);
  if (!canOpen) return null;
  return (
    // `block` at full width, as BottomCTA does it, rather than `display="full"`:
    // that one squares the corners off for an edge-to-edge bar, and this sits
    // inside the page's margins under a rounded CTA, so it takes the same 16.
    <Button
      color="primary"
      variant="weak"
      size="large"
      display="block"
      style={{ width: '100%' }}
      containerStyle={{ borderRadius: 16 }}
      {...rest}
      onClick={() => CampusMap.openPlace(place)}
    >
      {children}
    </Button>
  );
}
