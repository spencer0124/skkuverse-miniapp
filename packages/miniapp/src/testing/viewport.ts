import type { Viewport } from '../protocol';

/**
 * The iPhone overlay layout of the app's shell: 47 px of status bar plus a 44 px
 * header on top (inset 91 px), and a 34 px home indicator at the bottom. Measured
 * on the playground prototype, which draws the same overlay header.
 */
export const IPHONE_VIEWPORT: Viewport = {
  safeArea: { top: 47, bottom: 34, left: 0, right: 0 },
  contentSafeArea: { top: 44, bottom: 0, left: 0, right: 0 },
  chrome: 'glass',
};
