import type { HapticStyle } from '../protocol/params';
import { isCallable, notify } from '../transport';

export type { HapticStyle };

/** The device's haptic engine. Needs the `haptic` capability. */
export const Haptic = {
  /** Whether the app serves haptic taps to this page: true once `App.ready()` has resolved and the app grants `haptic`. */
  isSupported: () => isCallable('haptic.impact'),

  /** One tap of haptic feedback. */
  impact(style: HapticStyle): void {
    notify('haptic.impact', { style });
  },
};
