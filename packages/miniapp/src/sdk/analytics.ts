import { isCallable, notify } from '../transport';

/** The app's analytics. Needs the `analytics` capability. */
export const Analytics = {
  /** Whether the app records events for this page: true once `App.ready()` has resolved and the app grants `analytics`. */
  isSupported: () => isCallable('analytics.track'),

  /** Record an event through the app, beside the app's own events. */
  track(event: string, params?: Record<string, unknown>): void {
    notify('analytics.track', params ? { event, params } : { event });
  },
};
