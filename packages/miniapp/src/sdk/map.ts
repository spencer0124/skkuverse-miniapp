import { isGranted, notify } from '../transport';

/** The app's campus map. Needs the `map` capability. */
export const Map = {
  /** Whether the app can open its map on a place. A button that asks for it must not be drawn otherwise. */
  isSupported: () => isGranted('map.openPlace'),

  /**
   * Close this page and open the campus map on one place, sheet up. `place` is
   * `[<kind>:]<placeId>`, `event:<placeId>` for a festival place: the same
   * string as the app's `skkuverse://map?place=` link.
   */
  openPlace(place: string): void {
    notify('map.openPlace', { place });
  },
};
