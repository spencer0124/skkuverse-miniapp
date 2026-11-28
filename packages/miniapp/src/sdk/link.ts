import { isCallable, notify } from '../transport';

export interface LinkOptions {
  /**
   * An app's own scheme (`spotify:track:…`, `youtube://…`) the app tries first,
   * falling back to `url` when nothing on the device handles it. Leave it off
   * for a site whose https links its app already claims, such as Instagram: an
   * app that takes the scheme but ignores its path never reaches `url`.
   */
  appUrl?: string;
}

/** Addresses outside the page. Needs the `link` capability. */
export const Link = {
  /** Whether the app opens addresses for this page: true once `App.ready()` has resolved and the app grants `link`. */
  isSupported: () => isCallable('link.open'),

  /** Open `url` outside this page. */
  open(url: string, options: LinkOptions = {}): void {
    notify('link.open', options.appUrl ? { url, appUrl: options.appUrl } : { url });
  },

  /**
   * The click handler for an `<a href target="_blank">` that leaves the page.
   * Inside the app the tap goes to the app and the default is cancelled; in a
   * browser the anchor's own `href` does the work, which keeps middle-click,
   * long-press and popup blockers behaving. So does a tap before `App.ready()`
   * has resolved, or where the app does not serve `link`: the handler neither
   * cancels the click nor throws.
   */
  handleClick(event: { preventDefault(): void }, url: string, options: LinkOptions = {}): void {
    if (!Link.isSupported()) return;
    event.preventDefault();
    Link.open(url, options);
  },
};
