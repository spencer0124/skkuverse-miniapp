import { isCallable, notify } from '../transport';

export interface ShareOptions {
  /** What is shared: an http(s) link, usually one that opens the app. */
  url: string;
  /** The message that goes with it. */
  text?: string;
}

/** The app's share sheet. Needs the `share` capability. */
export const Share = {
  /** Whether the app can share for this page: true once `App.ready()` has resolved and the app grants `share`. */
  isSupported: () => isCallable('share.open'),

  /**
   * Open the share sheet on a link. The sheet's outcome is the player's
   * business: the page is not told whether anything was sent.
   */
  open({ url, text }: ShareOptions): void {
    notify('share.open', text ? { url, text } : { url });
  },
};
