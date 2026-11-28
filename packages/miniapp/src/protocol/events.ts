import { isRecord } from './params';
import { isViewport, type Viewport } from './viewport';

/** The events the host sends a page. */

export type { HapticStyle } from './params';

/**
 * Events the host sends every page. The page draws every screen, so the host
 * tells it what the player did to the app around it, and the page decides.
 */
export interface PageHostEvents {
  /**
   * The player pressed Android's back button. The page decides what it means: pause a run, close a sheet or leave.
   */
  'app.back': Record<string, never>;
  /** The page was hidden or shown again: the app went to the background, or another screen covers it. A page that runs a clock pauses itself while it is not visible. */
  'app.visibility': { visible: boolean };
  /** The safe-area insets changed, after a rotation for example. */
  'viewport.changed': Viewport;
}

/** Events the app sends, keyed by name, valued by data. */
export type HostEvents = PageHostEvents;

export type HostEvent = keyof HostEvents;
export type PageHostEvent = keyof PageHostEvents;

/** The DOM event the host's `receive` dispatches on `window`, with the message as `detail`. */
export const MESSAGE_EVENT = 'skkuverse:message';

/**
 * The data of one page event as the page receives it, validated and rebuilt, or
 * null. For the page: the host is trusted, but a malformed event is still
 * ignored rather than acted on.
 */
export function parsePageEvent<E extends PageHostEvent>(event: E, data: unknown): PageHostEvents[E] | null;
export function parsePageEvent(event: PageHostEvent, data: unknown): PageHostEvents[PageHostEvent] | null {
  switch (event) {
    case 'app.back':
      return {};
    case 'app.visibility':
      return isRecord(data) && typeof data.visible === 'boolean' ? { visible: data.visible } : null;
    case 'viewport.changed':
      return isViewport(data) ? data : null;
  }
}
