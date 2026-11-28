import type { HapticStyle } from '../protocol/params';
import { isGranted, notify } from '../transport';

export type { HapticStyle };

/** The device's haptic engine. Needs the `haptic` capability. */
export const Haptic = {
  /** Whether the app serves haptic taps to this page. */
  isSupported: () => isGranted('haptic.impact'),

  /** One tap of haptic feedback. */
  impact(style: HapticStyle): void {
    notify('haptic.impact', { style });
  },
};
