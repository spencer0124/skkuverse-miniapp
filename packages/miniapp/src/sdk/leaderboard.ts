import { isCallable, notify } from '../transport';

/** The app's native ranking screen. Needs the `leaderboard` capability. */
export const Leaderboard = {
  /** Whether the app opens a ranking for this page: true once `App.ready()` has resolved and the app grants `leaderboard`. */
  isSupported: () => isCallable('leaderboard.open'),

  /**
   * Open the ranking. The page is hidden while it shows: the app sends `app.visibility { visible: false }`, and
   * `{ visible: true }` when the player comes back, so a page pauses on the first and resumes on the second. Submit a
   * score with `Backend.call`, never here.
   */
  open(): void {
    notify('leaderboard.open', {});
  },
};
